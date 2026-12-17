import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { SUPABASE_CA_CERT } from "./supabase-ca";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
}

// The local Docker database runs on this computer, so it doesn't need encryption.
// Anything else (Supabase in production) MUST use TLS, and its certificate is checked against
// Supabase's own certificate authority, so nobody can pretend to be our database.
const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString);

// One shared pool of connections for the whole app.
const pool = new Pool({
  connectionString,
  ssl: isLocal ? false : { ca: SUPABASE_CA_CERT, rejectUnauthorized: true },
});

export const db = drizzle(pool, { schema });
