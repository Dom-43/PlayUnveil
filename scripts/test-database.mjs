// Shared by the tests that need a real database: a THROWAWAY local one, created and deleted each run.
import { randomBytes } from "node:crypto";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import pg from "pg";

// Teaches Node the "@/..." shortcut and extensionless imports. Next.js's own request helpers only work
// inside the site, so they are stand-ins: the session cookie is globalThis.testSession, there are no headers,
// redirect() and notFound() throw (as they do in Next.js), and after() runs its work straight away.
const root = pathToFileURL(`${process.cwd()}/`).href;
const STAND_INS = `
  export const cookies = async () => ({
    get: () => globalThis.testSession && { value: globalThis.testSession },
    set: (_name, value) => { globalThis.testSession = value; },
    delete: () => { globalThis.testSession = undefined; },
  });
  export const headers = async () => new Headers();
  export const notFound = () => { throw new Error("notFound"); };
  export const redirect = (url) => { throw new Error("redirect " + url); };
  export const after = (work) => { globalThis.afterWork ??= []; globalThis.afterWork.push(work()); };
`;
register(
  "data:text/javascript," +
    encodeURIComponent(`export async function resolve(spec, context, next) {
      if (["next/headers", "next/navigation", "next/server"].includes(spec)) {
        return { shortCircuit: true, url: "data:text/javascript," + encodeURIComponent(${JSON.stringify(STAND_INS)}) };
      }
      const base = spec.startsWith("@/") ? new URL(spec.slice(2), ${JSON.stringify(root)}).href
        : spec.startsWith(".") && context.parentURL?.startsWith(${JSON.stringify(root + "lib/")}) ? new URL(spec, context.parentURL).href : null;
      if (!base) return next(spec, context);
      for (const end of ["", ".ts", "/index.ts"]) {
        try { return await next(base + end, context); } catch (e) {
          if (!["ERR_MODULE_NOT_FOUND", "ERR_UNSUPPORTED_DIR_IMPORT"].includes(e.code)) throw e;
        }
      }
      return next(spec, context);
    }`),
);

export const refused = async (promise) => promise.then(() => false, () => true);

// Runs `tests({ check, q, db })` against a fresh database with every migration applied.
export async function runWithDatabase(tests) {
  const original = new URL(process.env.DATABASE_URL ?? "postgres://missing");
  if (!["127.0.0.1", "localhost"].includes(original.hostname)) {
    console.error("Refusing to run: DATABASE_URL is not the local database.");
    process.exit(1);
  }
  const testName = `unveil_test_${randomBytes(4).toString("hex")}`;
  const testUrl = new URL(original);
  testUrl.pathname = `/${testName}`;
  process.env.DATABASE_URL = testUrl.href;

  let passed = 0;
  let failed = 0;
  const check = (name, ok) => {
    if (ok) passed++;
    else failed++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  };

  const owner = new pg.Client({ connectionString: original.href });
  await owner.connect();
  await owner.query(`create database ${testName}`);
  const dropDatabase = () => owner.query(`drop database if exists ${testName} with (force)`);
  // If queries ever wait on each other forever, fail with a message instead of hanging.
  const timer = setTimeout(async () => {
    console.error("FAIL  timed out after 30 seconds: queries are probably waiting on each other");
    await dropDatabase();
    process.exit(1);
  }, 30_000);
  let db;
  try {
    ({ db } = await import("@/lib/db"));
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(db, { migrationsFolder: "drizzle" });
    const q = async (text, values) => (await db.$client.query(text, values)).rows;
    await tests({ check, q, db });
  } finally {
    clearTimeout(timer);
    db?.$client.on("error", () => {}); // connections still closing when the database is dropped
    await db?.$client.end();
    await dropDatabase();
    await owner.end();
  }
  console.log(`\n${passed} of ${passed + failed} passed`);
  process.exit(failed === 0 ? 0 : 1);
}
