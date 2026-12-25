// Tests for suspending players, against a throwaway local database (no network). Your data isn't touched.
// Run: npm run test:bans (Docker must be running)
import { randomBytes } from "node:crypto";
import { refused, runWithDatabase } from "./test-database.mjs";

await runWithDatabase(async ({ check, q }) => {
  const { banUser, unbanUser } = await import("@/lib/admin/users");
  const { findUserBySessionToken, hashToken } = await import("@/lib/auth/session");
  const { checkAdminGate } = await import("@/lib/auth/admin");
  const { getLeaderboard } = await import("@/lib/leaderboard");
  const { rankedCaseIds } = await import("@/lib/cases");
  const play = await import("@/lib/community/play");
  const { reportCase } = await import("@/lib/community/report");

  const addUser = async (name, role = "player") =>
    (await q("insert into users (username, password_hash, role, created_at) values ($1, 'x', $2, now() - interval '3 days') returning id", [name, role]))[0].id;
  const addSession = async (userId) => {
    const token = randomBytes(16).toString("hex");
    await q("insert into sessions (id, user_id, expires_at, mfa_verified_at) values ($1, $2, now() + interval '1 day', now())", [hashToken(token), userId]);
    return token;
  };
  const addCase = async (authorId) => {
    const [{ id }] = await q("insert into community_cases (author_id, status, content, published_at) values ($1, 'published', '{\"title\":\"T\"}', now()) returning id", [authorId]);
    await q("insert into community_case_solutions (case_id, solution) values ($1, '{}')", [id]);
    return id;
  };
  const actions = () => q("select admin_id, target_user_id, action, reason from admin_actions order by created_at");
  const bannedAt = async (id) => (await q("select banned_at from users where id = $1", [id]))[0].banned_at;

  const admin = await addUser("admin1", "admin");
  const admin2 = await addUser("admin2", "admin");
  const bob = await addUser("bob");
  const eve = await addUser("eve");
  const bobToken = await addSession(bob);
  await addSession(bob);
  const eveToken = await addSession(eve);
  const adminToken = await addSession(admin);
  const bobCase = await addCase(bob);
  for (const id of [bob, eve]) {
    await q("insert into submissions (user_id, case_id, who_answer, where_answer, why_answer, who_points, why_points, where_points, hint_penalty, total) values ($1, $2, 'a', 'b', 'c', 1, 1, 1, 0, 3)", [id, rankedCaseIds[0]]);
  }
  const onBoard = async () => (await getLeaderboard()).map((r) => r.username).sort().join();

  // Before the ban, so the "hidden" checks below can't pass by accident.
  check("before: bob is logged in", (await findUserBySessionToken(bobToken))?.id === bob);
  check("before: bob's case is listed, playable and markable", (await play.listPublishedCases()).length === 1 && !!(await play.getPlayableCase(bobCase)) && !!(await play.getPlayableSecret(bobCase)));
  check("before: both players on the leaderboard", (await onBoard()) === "bob,eve");

  // Who can't be banned
  check("an admin can't ban another admin", (await banUser(admin2, admin, "spam")) === "not-found" && !(await bannedAt(admin2)));
  check("an admin can't ban themselves", (await banUser(admin, admin, "spam")) === "not-found" && !(await bannedAt(admin)));
  check("a player id equal to the acting id is refused", (await banUser(bob, bob, "spam")) === "not-found" && !(await bannedAt(bob)));
  check("a malformed id is refused", (await banUser("' or 1=1 --", admin, "spam")) === "not-found");
  check("an unknown id is refused", (await banUser("00000000-0000-4000-8000-000000000000", admin, "spam")) === "not-found");
  check("a made-up reason is refused", (await banUser(bob, admin, "because")) === "not-found" && !(await bannedAt(bob)));
  check("refused bans leave no audit rows", (await actions()).length === 0);

  // If the audit row can't be written, nothing may change.
  await q("alter table admin_actions add constraint test_block check (false) not valid");
  check("audit log broken: the ban fails", await refused(banUser(bob, admin, "spam")));
  check("audit log broken: bob isn't banned and is still logged in", !(await bannedAt(bob)) && !!(await findUserBySessionToken(bobToken)));
  await q("alter table admin_actions drop constraint test_block");

  // Race: ten bans at once.
  const results = await Promise.all(Array.from({ length: 10 }, () => banUser(bob, admin, "harassment")));
  check("ten bans at once: exactly one works", results.filter((r) => r === "ok").length === 1);
  const log = await actions();
  check("ten bans at once: exactly one audit row, with who, whom and why", log.length === 1 && log[0].admin_id === admin && log[0].target_user_id === bob && log[0].action === "ban" && log[0].reason === "harassment");

  // What a ban does
  check("bob's sessions are deleted", (await q("select 1 from sessions where user_id = $1", [bob])).length === 0);
  check("bob's old cookie no longer works", (await findUserBySessionToken(bobToken)) === null);
  const lateToken = await addSession(bob); // a login that was already running when the ban happened
  check("a session created during the ban doesn't work", (await findUserBySessionToken(lateToken)) === null);
  check("other players are still logged in", (await findUserBySessionToken(eveToken))?.id === eve);
  check("bob is off the leaderboard, eve stays", (await onBoard()) === "eve");
  check("bob's case isn't listed", (await play.listPublishedCases()).length === 0);
  check("bob's case can't be opened", (await play.getPlayableCase(bobCase)) === null);
  check("bob's case can't be marked", (await play.getPlayableSecret(bobCase)) === null);
  check("bob's hidden case can't be reported", (await reportCase(bobCase, eve, "spam", "")) === "not-found");
  check("nothing of bob's was deleted", (await q("select 1 from submissions where user_id = $1", [bob])).length === 1 && (await q("select 1 from community_cases where author_id = $1", [bob])).length === 1);

  // Reports by suspended players don't count towards the automatic pause.
  const eveCase = await addCase(eve);
  const reporters = [];
  for (const name of ["r1", "r2", "r3", "r4"]) reporters.push(await addUser(name));
  await reportCase(eveCase, reporters[0], "spam", "");
  await reportCase(eveCase, reporters[1], "spam", "");
  await banUser(reporters[0], admin, "report_abuse");
  check("third report, but one reporter is suspended: not paused", (await reportCase(eveCase, reporters[2], "spam", "")) === "ok");
  check("three reporters in good standing: paused", (await reportCase(eveCase, reporters[3], "spam", "")) === "paused");

  // The admin area has its own login query.
  check("admin gate works for an admin", (await checkAdminGate(adminToken)).status === "needs-setup");
  await q("alter table users drop constraint users_admin_not_banned_check");
  await q("update users set banned_at = now(), ban_reason = 'other' where id = $1", [admin]);
  check("admin gate refuses a suspended admin, even if the database rule were gone", (await checkAdminGate(adminToken)).status === "not-admin");
  await q("update users set banned_at = null, ban_reason = null where id = $1", [admin]);
  await q("alter table users add constraint users_admin_not_banned_check check (role <> 'admin' or banned_at is null)");

  // The database's own rules
  check("database refuses a suspended admin", await refused(q("update users set banned_at = now(), ban_reason = 'other' where id = $1", [admin2])));
  check("database refuses making a suspended player an admin", await refused(q("update users set role = 'admin' where id = $1", [bob])));
  check("database refuses a ban without a reason", await refused(q("update users set banned_at = now() where id = $1", [eve])));
  check("database refuses a made-up reason", await refused(q("update users set banned_at = now(), ban_reason = 'x' where id = $1", [eve])));
  check("row level security is on for admin_actions", (await q("select relrowsecurity as on from pg_class where relname = 'admin_actions'"))[0].on);

  // Unban
  check("unbanning someone who isn't banned does nothing", (await unbanUser(eve, admin)) === "not-found");
  check("a malformed id can't be unbanned", (await unbanUser("x", admin)) === "not-found");
  check("unban works once", (await unbanUser(bob, admin)) === "ok" && (await unbanUser(bob, admin)) === "not-found");
  check("unban is in the audit log", (await actions()).filter((a) => a.action === "unban" && a.target_user_id === bob).length === 1);
  check("bob's case and leaderboard place are back", !!(await play.getPlayableCase(bobCase)) && (await onBoard()) === "bob,eve");
  check("bob's old cookie still doesn't work", (await findUserBySessionToken(bobToken)) === null);

  // Deleted accounts: the record stays, the link goes.
  await q("delete from users where id = $1", [bob]);
  const after = await actions();
  check("deleting the account keeps the record but not the link", after.length === 3 && after.filter((a) => a.target_user_id === null).length === 2);

  // The privacy policy promises 12 months for this log, and 30 days for security records.
  const { deleteExpiredRows } = await import("@/lib/cleanup");
  await q("delete from admin_actions");
  await q("insert into admin_actions (action, reason, created_at) values ('ban', 'spam', now() - interval '12 months 1 day'), ('ban', 'other', now() - interval '12 months' + interval '1 day')");
  await q("insert into security_events (type, created_at) values ('signup', now() - interval '31 days'), ('login_success', now() - interval '29 days')");
  await deleteExpiredRows();
  check("the clean-up deletes admin actions after 12 months, not before", (await actions()).map((a) => a.reason).join() === "other");
  const oldEvents = await q("select type from security_events where created_at < now() - interval '28 days'");
  check("the clean-up still deletes security records after 30 days", oldEvents.map((e) => e.type).join() === "login_success");
});
