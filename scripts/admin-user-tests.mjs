// Tests for the fresh two-factor code and the players page, against a throwaway local database.
// Run: npm run test:admin-users (Docker must be running)
import { randomBytes } from "node:crypto";
import { runWithDatabase } from "./test-database.mjs";

process.env.MFA_ENCRYPTION_KEY = randomBytes(32).toString("hex"); // a throwaway key, only for this test
process.env.IP_HASH_SECRET ??= randomBytes(32).toString("hex");

await runWithDatabase(async ({ check, q, db }) => {
  const { checkAdminCode } = await import("@/lib/auth/admin-code");
  const mfa = await import("@/lib/auth/mfa");
  const { searchUsers, getUserForAdmin, listAdminActions } = await import("@/lib/admin/user-lookup");
  const { banUser } = await import("@/lib/admin/users");

  const addUser = async (name, role = "player") =>
    (await q("insert into users (username, password_hash, role) values ($1, 'SECRET-HASH', $2) returning id", [name, role]))[0].id;
  const addAdmin = async (name, enabled = true) => {
    const id = await addUser(name, "admin");
    const secret = mfa.newTotpSecret();
    await q("insert into admin_mfa (user_id, secret_encrypted, enabled_at) values ($1, $2, $3)", [id, mfa.encryptSecret(secret, id), enabled ? new Date() : null]);
    return { id, code: (offset = 0) => mfa.totpCode(secret, mfa.currentStep() + offset) };
  };
  const reset = (id) => q("update admin_mfa set last_used_step = 0 where user_id = $1", [id]);
  const attempts = async (id) => (await q("select count from rate_limits where key = $1", [`mfa:${id}`]))[0]?.count ?? 0;
  // Never equal to a code that is valid now, just before or just after.
  const wrongCode = (admin) => {
    const real = [-1, 0, 1, 2].map((o) => admin.code(o));
    return ["000000", "111111", "222222", "333333", "444444"].find((c) => !real.includes(c));
  };

  // ---------- The fresh code ----------
  const a = await addAdmin("admin_a");
  const b = await addAdmin("admin_b");
  const first = a.code();
  check("a correct code is accepted", (await checkAdminCode(a.id, first, "action")) === "app-code");
  check("the same code again is refused", (await checkAdminCode(a.id, first, "action")) === "wrong");
  await reset(a.id);
  const spaced = a.code();
  check("a code typed as '123 456' is accepted", (await checkAdminCode(a.id, ` ${spaced.slice(0, 3)} ${spaced.slice(3)} `, "action")) === "app-code");
  check("another admin's code is refused", (await checkAdminCode(b.id, a.code(1), "action")) === "wrong");
  check("an empty code is refused", (await checkAdminCode(b.id, "", "action")) === "wrong");

  await q("delete from rate_limits");
  await reset(a.id);
  const raced = a.code();
  // Hold the admin's row, so all five have read "not used yet" before any of them can claim the code.
  const holder = await db.$client.connect();
  await holder.query("begin");
  await holder.query("select 1 from admin_mfa where user_id = $1 for update", [a.id]);
  const racing = Promise.all(Array.from({ length: 5 }, () => checkAdminCode(a.id, raced, "action")));
  const waiting = async () => (await q("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'"))[0].n;
  while ((await waiting()) < 5) await new Promise((r) => setTimeout(r, 20));
  await holder.query("commit");
  holder.release();
  const race = await racing;
  check("the same code sent five times at once works once", race.filter((r) => r === "app-code").length === 1);

  // Recovery codes: for logging in only.
  await q("delete from rate_limits");
  const [recovery] = mfa.newRecoveryCodes();
  await q("insert into admin_recovery_codes (user_id, code_hash) values ($1, $2)", [a.id, mfa.hashRecoveryCode(recovery)]);
  check("a recovery code can't approve an action", (await checkAdminCode(a.id, recovery, "action")) === "wrong");
  check("and trying it doesn't use it up", (await q("select 1 from admin_recovery_codes where used_at is null")).length === 1);
  check("another admin can't use it", (await checkAdminCode(b.id, recovery, "login")) === "wrong");
  check("it still works for logging in", (await checkAdminCode(a.id, recovery, "login")) === "recovery-code");
  check("but only once", (await checkAdminCode(a.id, recovery, "login")) === "wrong");

  // Accounts without finished two-factor
  const half = await addAdmin("admin_half", false);
  check("an unfinished two-factor setup can't approve anything", (await checkAdminCode(half.id, half.code(), "action")) === "wrong");
  const plain = await addUser("plain");
  check("an account without two-factor can't approve anything", (await checkAdminCode(plain, "123456", "action")) === "wrong");

  // Guess limits
  await q("delete from rate_limits");
  await reset(a.id);
  for (let i = 0; i < 4; i++) await checkAdminCode(a.id, wrongCode(a), "action");
  check("four wrong codes are counted", (await attempts(a.id)) === 4);
  check("a correct code still works after four wrong ones", (await checkAdminCode(a.id, a.code(), "action")) === "app-code");
  check("a correct code gives back only its own attempt", (await attempts(a.id)) === 4);
  check("the fifth wrong code is just wrong", (await checkAdminCode(a.id, wrongCode(a), "login")) === "wrong");
  await reset(a.id);
  check("then even a correct code is refused, on both forms", (await checkAdminCode(a.id, a.code(), "action")) === "too-many" && (await checkAdminCode(a.id, a.code(), "login")) === "too-many");
  check("another admin isn't affected", (await checkAdminCode(b.id, b.code(), "action")) === "app-code");
  await q("delete from rate_limits");
  const guesses = await Promise.all(Array.from({ length: 12 }, () => checkAdminCode(b.id, wrongCode(b), "action")));
  check("twelve guesses at once: only five are checked", guesses.filter((r) => r === "wrong").length === 5);
  await q("delete from rate_limits");
  await q("insert into rate_limits (key, count, reset_at) values ($1, 20, now() + interval '1 hour')", [`mfa-day:${b.id}`]);
  await reset(b.id);
  check("the daily limit also blocks", (await checkAdminCode(b.id, b.code(), "action")) === "too-many");
  await q("delete from rate_limits");
  for (let i = 0; i < 8; i++) {
    await reset(b.id);
    await checkAdminCode(b.id, b.code(), "action");
  }
  await reset(b.id);
  check("nine correct codes in a row don't lock the admin out", (await checkAdminCode(b.id, b.code(), "action")) === "app-code");
  await Promise.all(globalThis.afterWork);
  check("wrong codes for actions are in the security log", (await q("select 1 from security_events where type = 'mfa_failed' and detail = 'action'")).length > 0);

  // ---------- Finding players ----------
  const names = async (text) => (await searchUsers(text))?.map((u) => u.username).join();
  await addUser("a_b");
  await addUser("axb");
  check("search finds part of a name, any case", (await names(" LAI ")) === "plain");
  check("'_' is a normal character, not a wildcard", (await names("a_b")) === "a_b");
  for (const bad of ["%", "' or 1=1 --", "a b", "x".repeat(21)]) {
    check(`search refuses ${JSON.stringify(bad)}`, (await searchUsers(bad)) === null);
  }
  for (let i = 0; i < 30; i++) await addUser(`many${i}`);
  check("at most 25 results", (await searchUsers("many")).length === 25 && (await searchUsers("")).length === 25);

  // ---------- One player ----------
  await q("insert into submissions (user_id, case_id, who_answer, where_answer, why_answer, who_points, why_points, where_points, hint_penalty, total) values ($1, 'c', 'a', 'b', 'PRIVATE-ANSWER', 1, 1, 1, 0, 3)", [plain]);
  await q("insert into interrogation_messages (user_id, case_id, suspect_id, role, content) values ($1, 'c', 's', 'player', 'PRIVATE-QUESTION')", [plain]);
  await q("insert into community_cases (author_id, status, content) values ($1, 'draft', '{\"title\":\"PRIVATE-DRAFT\"}'), ($1, 'pending', '{\"title\":\"Sent in\"}')", [plain]);
  await q("insert into sessions (id, user_id, expires_at) values ('PRIVATE-SESSION', $1, now() + interval '1 day')", [plain]);
  const shown = await getUserForAdmin(plain);
  check("the player page has the right counts", shown.answersSent === 1 && shown.reportsSent === 0 && shown.drafts === 1 && shown.cases.length === 1 && shown.cases[0].title === "Sent in");
  check("and nothing private", !/PRIVATE|SECRET/.test(JSON.stringify([shown, await searchUsers("plain")])));
  check("a malformed id finds nobody", (await getUserForAdmin("x' or 1=1")) === null && (await listAdminActions("x")).length === 0);
  check("an unknown id finds nobody", (await getUserForAdmin("00000000-0000-4000-8000-000000000000")) === null);

  // ---------- History ----------
  const other = (await q("select id from users where username = 'axb'"))[0].id;
  await banUser(plain, a.id, "spam");
  await banUser(other, b.id, "cheating");
  const all = await listAdminActions();
  check("history lists every action, newest first, with names", all.length === 2 && all[0].admin === "admin_b" && all[0].target === "axb" && all[1].admin === "admin_a" && all[1].target === "plain");
  const one = await listAdminActions(plain);
  check("a player's history only has their own", one.length === 1 && one[0].reason === "spam");
  await q("delete from users where id = $1", [plain]);
  check("a deleted player stays in the history without a name", (await listAdminActions()).some((x) => x.target === null && x.reason === "spam"));

  // ---------- The actions themselves, called directly with no page or proxy.ts in front ----------
  await q("delete from rate_limits");
  const { suspendPlayer, liftSuspension, deletePlayer } = await import("@/app/admin/users/actions");
  const { hashToken } = await import("@/lib/auth/session");
  const login = async (userId, mfaAge) => {
    const token = randomBytes(16).toString("hex");
    await q(`insert into sessions (id, user_id, expires_at, mfa_verified_at) values ($1, $2, now() + interval '1 day', now() - $3::interval)`, [hashToken(token), userId, mfaAge]);
    return token;
  };
  const form = (fields) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(fields)) data.set(key, value);
    return data;
  };
  // What happened: the error message shown, or where the admin was sent.
  const run = async (session, action, fields) => {
    globalThis.testSession = session;
    try {
      const args = action !== liftSuspension ? [null, form(fields)] : [form(fields)];
      return (await action(...args))?.error;
    } catch (e) {
      return e.message;
    }
  };
  const victim = await addUser("victim");
  const isBanned = async (id) => (await q("select banned_at from users where id = $1", [id]))[0].banned_at !== null;
  const player = await login(other, null);
  const stale = await login(a.id, "13 hours");
  const fresh = await login(a.id, "1 minute");
  const ask = (code, more = {}) => ({ userId: victim, reason: "spam", code, ...more });

  await reset(a.id);
  check("suspend refuses a visitor", (await run(undefined, suspendPlayer, ask(a.code()))) === "notFound");
  await q("update users set banned_at = null, ban_reason = null where id = $1", [other]);
  check("suspend refuses a normal player, even with an admin's code", (await run(player, suspendPlayer, ask(a.code()))) === "notFound");
  check("suspend refuses an admin whose 12 hours are over", (await run(stale, suspendPlayer, ask(a.code()))) === "redirect /admin/verify");
  check("suspend refuses a wrong code", /code didn't work/.test(await run(fresh, suspendPlayer, ask(wrongCode(a)))));
  check("suspend refuses another admin's code", /code didn't work/.test(await run(fresh, suspendPlayer, ask(b.code()))));
  check("suspend refuses a missing or made-up reason", (await run(fresh, suspendPlayer, ask(a.code(), { reason: "" }))) === "Choose a reason." && (await run(fresh, suspendPlayer, ask(a.code(), { reason: "x" }))) === "Choose a reason.");
  check("suspend refuses another admin as the target", /can't be suspended/.test(await run(fresh, suspendPlayer, ask(a.code(), { userId: b.id }))) && !(await isBanned(b.id)));
  check("after all that, nobody is suspended", !(await isBanned(victim)));
  await reset(a.id);
  check("suspend works with a fresh code", (await run(fresh, suspendPlayer, ask(a.code()))) === `redirect /admin/users/${victim}?done=suspended` && (await isBanned(victim)));
  check("lift refuses a visitor", (await run(undefined, liftSuspension, { userId: victim })) === "notFound");
  check("lift refuses a normal player", (await run(player, liftSuspension, { userId: victim })) === "notFound" && (await isBanned(victim)));
  check("lift refuses an admin whose 12 hours are over", (await run(stale, liftSuspension, { userId: victim })) === "redirect /admin/verify" && (await isBanned(victim)));
  check("lift works for an admin", (await run(fresh, liftSuspension, { userId: victim })) === `redirect /admin/users/${victim}?done=lifted` && !(await isBanned(victim)));
  await Promise.all(globalThis.afterWork);
  check("the security log doesn't hold the player's id", (await q("select 1 from security_events where type in ('user_banned', 'user_unbanned') and (user_id = $1 or detail = $1::text)", [victim])).length === 0);

  // ---------- Deleting an account as an admin ----------
  const { deleteUserAsAdmin } = await import("@/lib/admin/users");
  await q("delete from rate_limits");
  const exists = async (id) => (await q("select 1 from users where id = $1", [id])).length === 1;
  const kid = await addUser("kid");
  const kidSession = await login(kid, null);
  await q("insert into submissions (user_id, case_id, who_answer, where_answer, why_answer, who_points, why_points, where_points, hint_penalty, total) values ($1, 'c', 'a', 'b', 'c', 1, 1, 1, 0, 3)", [kid]);
  const [{ id: kidCase }] = await q("insert into community_cases (author_id, status, content) values ($1, 'published', '{\"title\":\"Kid case\"}') returning id", [kid]);
  await q("insert into community_reports (case_id, reporter_id, reason) values ($1, $2, 'spam')", [kidCase, other]);

  check("delete refuses a player who isn't suspended", (await deleteUserAsAdmin(kid, a.id, "kid", "underage")) === "not-found" && (await exists(kid)));
  await banUser(kid, a.id, "underage");
  check("delete refuses the wrong username", (await deleteUserAsAdmin(kid, a.id, "kido", "underage")) === "not-found" && (await deleteUserAsAdmin(kid, a.id, "", "underage")) === "not-found");
  check("delete refuses another player's id with this username", (await deleteUserAsAdmin(other, a.id, "kid", "underage")) === "not-found" && (await exists(other)));
  check("delete refuses a malformed id", (await deleteUserAsAdmin("' or 1=1 --", a.id, "kid", "underage")) === "not-found");
  check("delete refuses reasons that aren't serious enough", (await deleteUserAsAdmin(kid, a.id, "kid", "cheating")) === "not-found" && (await deleteUserAsAdmin(kid, a.id, "kid", "x")) === "not-found");
  // Admins can't be suspended, so take that database rule away to test this one on its own.
  await q("alter table users drop constraint users_admin_not_banned_check");
  await q("update users set banned_at = now(), ban_reason = 'other' where id = any($1)", [[a.id, b.id]]);
  check("delete refuses another admin, even a suspended one", (await deleteUserAsAdmin(b.id, a.id, "admin_b", "other")) === "not-found" && (await exists(b.id)));
  check("delete refuses the acting id itself", (await deleteUserAsAdmin(kid, kid, "kid", "underage")) === "not-found" && (await exists(kid)));
  await q("update users set banned_at = null, ban_reason = null where role = 'admin'");
  await q("alter table users add constraint users_admin_not_banned_check check (role <> 'admin' or banned_at is null)");

  await q("alter table admin_actions add constraint test_block check (action <> 'delete') not valid");
  check("audit log broken: nothing is deleted", (await deleteUserAsAdmin(kid, a.id, "kid", "underage").then(() => false, () => true)) && (await exists(kid)));
  await q("alter table admin_actions drop constraint test_block");

  // Through the action
  const askDelete = (code, more = {}) => ({ userId: kid, reason: "underage", username: "kid", code, ...more });
  await reset(a.id);
  check("delete action refuses a visitor and a normal player", (await run(undefined, deletePlayer, askDelete(a.code()))) === "notFound" && (await run(player, deletePlayer, askDelete(a.code()))) === "notFound");
  check("delete action refuses the suspended player himself", (await run(kidSession, deletePlayer, askDelete(a.code()))) === "notFound");
  check("delete action refuses an admin whose 12 hours are over", (await run(stale, deletePlayer, askDelete(a.code()))) === "redirect /admin/verify");
  check("delete action refuses a wrong code", /code didn't work/.test(await run(fresh, deletePlayer, askDelete(wrongCode(a)))));
  check("delete action refuses a bad reason", (await run(fresh, deletePlayer, askDelete(a.code(), { reason: "cheating" }))) === "Choose a reason.");
  check("delete action refuses a wrong username", /Nothing was deleted/.test(await run(fresh, deletePlayer, askDelete(a.code(), { username: "KID" }))));
  check("the code that was just used can't delete either", /code didn't work/.test(await run(fresh, deletePlayer, askDelete(a.code()))));
  check("after all that, kid still exists", await exists(kid));
  const othersBefore = (await q("select count(*)::int as n from users"))[0].n;
  await reset(a.id);
  check("delete works with everything right", (await run(fresh, deletePlayer, askDelete(a.code()))) === "redirect /admin/users?done=deleted" && !(await exists(kid)));
  check("only that one account is gone", (await q("select count(*)::int as n from users"))[0].n === othersBefore - 1);
  check("their answers, sessions, cases and reports about them are gone", (await q("select 1 from submissions where user_id = $1 union all select 1 from sessions where user_id = $1 union all select 1 from community_cases where id = $2 union all select 1 from community_reports where case_id = $2", [kid, kidCase])).length === 0);
  const [record] = await q("select * from admin_actions where action = 'delete'");
  check("the record says who did it and why, not whose account it was", record.admin_id === a.id && record.reason === "underage" && record.target_user_id === null);
  await Promise.all(globalThis.afterWork);
  const traces = JSON.stringify([await q("select * from admin_actions"), await q("select * from security_events")]);
  check("no log mentions the deleted player's id or name", !traces.includes(kid) && !traces.includes('"kid"'));
  check("the history page still works", (await listAdminActions()).some((x) => x.action === "delete" && x.target === null));

  // Lifting the suspension and deleting at the same moment: one wins, never both.
  const twin = await addUser("twin");
  await banUser(twin, a.id, "spam");
  const { unbanUser } = await import("@/lib/admin/users");
  const both = await Promise.all([unbanUser(twin, a.id), deleteUserAsAdmin(twin, b.id, "twin", "spam"), deleteUserAsAdmin(twin, a.id, "twin", "spam")]);
  check("lift and two deletes at once: exactly one works", both.filter((r) => r === "ok").length === 1);
});
