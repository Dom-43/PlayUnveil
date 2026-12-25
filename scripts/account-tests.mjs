// Tests for the suspended login, the data download and account deletion, against a throwaway local database.
// Run: npm run test:account (Docker must be running)
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { runWithDatabase } from "./test-database.mjs";

process.env.IP_HASH_SECRET ??= randomBytes(32).toString("hex");
delete process.env.ANTHROPIC_API_KEY; // nothing here may ever call the AI

// ---------- Who may use the special "suspended" lookups ----------
// A new page that used getAccountOwner() by mistake would let suspended players in, so the list is fixed.
const sources = ["app", "lib"]
  .flatMap((dir) => readdirSync(dir, { recursive: true }).map((f) => `${dir}/${f}`))
  .filter((f) => /\.tsx?$/.test(f));
const usersOf = (name) => sources.filter((f) => new RegExp(`\\b${name}\\(`).test(readFileSync(f, "utf8"))).sort().join();

await runWithDatabase(async ({ check, q }) => {
  const { login } = await import("@/app/login/actions");
  const { deleteAccount, downloadMyData } = await import("@/app/profile/actions");
  const create = await import("@/app/create/actions");
  const community = await import("@/app/community/[id]/actions");
  const { hashPassword } = await import("@/lib/auth/password");
  const session = await import("@/lib/auth/session");
  const { banUser, unbanUser } = await import("@/lib/admin/users");

  check("only the profile actions use getAccountOwner()", usersOf("getAccountOwner") === "app/profile/actions.ts,lib/auth/session.ts");
  check("only the suspended page uses getSuspendedUser()", usersOf("getSuspendedUser") === "app/suspended/page.tsx,lib/auth/session.ts");
  check("nothing else uses the token lookup", usersOf("findSuspendedUserBySessionToken") === "lib/auth/session.ts");

  const PASSWORD = "test-only-walrus-kettle";
  const passwordHash = await hashPassword(PASSWORD);
  const addUser = async (name, role = "player") =>
    (await q("insert into users (username, password_hash, role) values ($1, $2, $3) returning id", [name, passwordHash, role]))[0].id;
  const form = (fields) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(fields)) data.set(key, value);
    return data;
  };
  // What an action did: the value it returned, or where it sent the player.
  const run = async (work) => {
    try {
      return await work();
    } catch (e) {
      return e.message;
    }
  };
  const logIn = async (username, password = PASSWORD) => {
    globalThis.testSession = undefined;
    const result = await run(() => login(null, form({ username, password })));
    return { result, token: globalThis.testSession };
  };
  const noLimits = () => q("delete from rate_limits");

  const admin = await addUser("boss", "admin");
  const bob = await addUser("bob");
  const zara = await addUser("zara");

  // ---------- Logging in while suspended ----------
  const before = await logIn("bob");
  check("before: bob logs in normally", before.result === "redirect /" && (await session.findUserBySessionToken(before.token))?.id === bob);
  check("before: a normal session isn't a suspended one", (await session.findSuspendedUserBySessionToken(before.token)) === null);
  await banUser(bob, admin, "cheating");
  check("the old session doesn't open the suspended page either", (await session.findSuspendedUserBySessionToken(before.token)) === null);
  const wrong = await logIn("bob", "not-the-password");
  check("wrong password: the usual message and no session", wrong.result.error === "Invalid username or password." && !wrong.token);
  const banned = await logIn("bob");
  check("right password: sent to /suspended", banned.result === "redirect /suspended" && !!banned.token);
  check("that session is not logged in", (await session.findUserBySessionToken(banned.token)) === null);
  const shown = await session.findSuspendedUserBySessionToken(banned.token);
  check("it finds only bob and his reason", shown?.id === bob && shown.banReason === "cheating" && Object.keys(shown).sort().join() === "banReason,bannedAt,id,username");
  check("a made-up token finds nobody", (await session.findSuspendedUserBySessionToken("x")) === null);
  await q("update sessions set expires_at = now() - interval '1 minute' where user_id = $1", [bob]);
  check("an expired suspended session finds nobody", (await session.findSuspendedUserBySessionToken(banned.token)) === null);

  // ---------- A suspended player tries everything ----------
  const [{ id: bobCase }] = await q("insert into community_cases (author_id, status, content) values ($1, 'draft', '{\"title\":\"Bob draft\"}') returning id", [bob]);
  const [{ id: zaraCase }] = await q("insert into community_cases (author_id, status, content, published_at) values ($1, 'published', '{\"title\":\"Zara case\"}', now()) returning id", [zara]);
  await q("insert into community_case_solutions (case_id, solution) values ($1, '{\"story\":\"BOB-SOLUTION\"}'), ($2, '{\"story\":\"ZARA-SOLUTION\"}')", [bobCase, zaraCase]);
  const snapshot = async () => JSON.stringify([await q("select * from community_cases order by id"), await q("select * from community_reports"), await q("select * from submissions")]);
  const bobSession = (await logIn("bob")).token;
  const untouched = await snapshot();
  const attempts = {
    createCase: () => create.createCase(),
    saveCase: () => create.saveCase(bobCase, {}),
    deleteCase: () => create.deleteCase(form({ caseId: bobCase })),
    submitCase: () => create.submitCase(form({ caseId: bobCase })),
    withdrawCase: () => create.withdrawCase(form({ caseId: bobCase })),
    submitCommunityAnswer: () => community.submitCommunityAnswer(null, form({ caseId: zaraCase })),
    reportCommunityCase: () => community.reportCommunityCase(null, form({ caseId: zaraCase, reason: "spam" })),
  };
  check("the list covers every create and community action", Object.keys({ ...create, ...community }).sort().join() === Object.keys(attempts).sort().join());
  for (const [name, attempt] of Object.entries(attempts)) {
    globalThis.testSession = bobSession;
    const result = await run(attempt);
    check(`suspended: ${name} treats him as logged out`, result === "redirect /login" || /log in/i.test(result?.error ?? ""));
  }
  check("and nothing changed", (await snapshot()) === untouched);

  // ---------- Downloading data ----------
  const fill = async (id, mark) => {
    await q("insert into hint_purchases (user_id, case_id, hint_id) values ($1, 'c', $2)", [id, `${mark}-HINT`]);
    await q("insert into submissions (user_id, case_id, who_answer, where_answer, why_answer, who_points, why_points, where_points, hint_penalty, total) values ($1, 'c', 'a', 'b', $2, 1, 1, 1, 0, 3)", [id, `${mark}-ANSWER`]);
    await q("insert into interrogation_messages (user_id, case_id, suspect_id, role, content) values ($1, 'c', 's', 'player', $2)", [id, `${mark}-QUESTION`]);
  };
  await fill(bob, "BOB");
  await fill(zara, "ZARA");
  await q("insert into community_reports (case_id, reporter_id, reason, note) values ($1, $2, 'spam', 'BOB-REPORT'), ($3, $4, 'spam', 'ZARA-REPORT')", [zaraCase, bob, bobCase, zara]);
  await q("update community_cases set reviewed_by = $1 where id = $2", [admin, bobCase]);
  await q("insert into security_events (type, user_id, ip_hash, detail) values ('login_success', $1, 'IP-HASH-VALUE', 'EVENT-DETAIL')", [bob]);

  await noLimits();
  const download = async (token, password) => {
    globalThis.testSession = token;
    return run(() => downloadMyData(null, form({ password })));
  };
  check("download refuses a visitor", (await download(undefined, PASSWORD)) === "redirect /login");
  const refusedDownload = await download(bobSession, "not-the-password");
  check("download refuses a wrong password", /isn't right/.test(refusedDownload.error) && !refusedDownload.file);
  check("download refuses an empty and a huge password", !!(await download(bobSession, "")).error && !!(await download(bobSession, "x".repeat(200_000))).error);
  const { file } = await download(bobSession, PASSWORD);
  const data = JSON.parse(file);
  check("a suspended player can download his data", data.account.username === "bob" && data.account.suspensionReason === "cheating");
  check("everything of his is in it", ["BOB-HINT", "BOB-ANSWER", "BOB-QUESTION", "BOB-REPORT", "BOB-SOLUTION", "Bob draft"].every((t) => file.includes(t)) && data.suspensionHistory.length === 1 && data.securityRecords.length > 0);
  check("nothing of anyone else's is", !/zara/i.test(file) && !file.includes(zara));
  check("no password hash, session, IP hash or log detail", ![passwordHash, session.hashToken(bobSession), bobSession, "argon2", "IP-HASH-VALUE", "EVENT-DETAIL"].some((t) => file.includes(t)));
  check("no trace of the admin who acted", !file.includes(admin) && !file.includes("boss"));
  const zaraSession = (await logIn("zara")).token;
  const zaraFile = (await download(zaraSession, PASSWORD)).file;
  check("a normal player gets only her own", zaraFile.includes("ZARA-ANSWER") && !/BOB|Bob|bob/.test(zaraFile));

  // Every table that points at a user is either exported or left out on purpose.
  const linked = (await q("select distinct conrelid::regclass::text as t from pg_constraint where confrelid = 'users'::regclass order by 1")).map((r) => r.t).join();
  check("no new table is linked to users without a decision about the download", linked === "admin_actions,admin_mfa,admin_recovery_codes,community_cases,community_reports,hint_purchases,interrogation_messages,security_events,sessions,submissions");

  // ---------- Limits, shared by both forms ----------
  await noLimits();
  const remove = async (token, password, more = { understand: "on" }) => {
    globalThis.testSession = token;
    return run(() => deleteAccount(null, form({ password, ...more })));
  };
  for (let i = 0; i < 3; i++) await download(zaraSession, "wrong-guess-here");
  for (let i = 0; i < 2; i++) await remove(zaraSession, "wrong-guess-here");
  check("five wrong guesses across both forms block both", /Too many/.test((await download(zaraSession, PASSWORD)).error) && /Too many/.test((await remove(zaraSession, PASSWORD)).error));
  check("another player isn't affected", !!(await download(bobSession, PASSWORD)).file);
  await noLimits();
  for (let i = 0; i < 5; i++) await download(zaraSession, PASSWORD);
  check("the sixth download in an hour is refused", /in an hour/.test((await download(zaraSession, PASSWORD)).error));

  // ---------- Deleting ----------
  await noLimits();
  check("delete refuses a visitor", (await remove(undefined, PASSWORD)) === "redirect /login");
  check("delete refuses a wrong password and a missing tick", !!(await remove(bobSession, "not-the-password")).error && !!(await remove(bobSession, PASSWORD, {})).error);
  check("bob still exists", (await q("select 1 from users where id = $1", [bob])).length === 1);

  // Lifting the suspension
  await unbanUser(bob, admin);
  check("after lifting: no longer a suspended session", (await session.findSuspendedUserBySessionToken(bobSession)) === null);
  check("after lifting: logs in normally again", (await logIn("bob")).result === "redirect /");
  await banUser(bob, admin, "spam");
  const last = (await logIn("bob")).token;
  check("a suspended player can delete his account", (await remove(last, PASSWORD)) === "redirect /" && (await q("select 1 from users where id = $1", [bob])).length === 0);
  check("his things are gone, zara's are not", (await q("select 1 from submissions")).length === 1 && (await q("select 1 from community_cases")).length === 1 && (await q("select 1 from users where id = $1", [zara])).length === 1);
  await Promise.all(globalThis.afterWork);
  check("the log shows downloads and wrong passwords", (await q("select distinct type from security_events where type in ('data_downloaded', 'download_password_wrong', 'delete_password_wrong', 'login_banned')")).length === 4);
});
