import { sql } from "drizzle-orm";
import { check, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp,uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { CommunityCaseContent, CommunityCaseSecret } from "../community/validate";

// Why an account was suspended. A fixed list, so nothing private gets typed into it.
export const banReasons = [
  "harassment",
  "inappropriate_content",
  "cheating",
  "report_abuse",
  "spam",
  "underage",
  "other",
] as const;
export type BanReason = (typeof banReasons)[number];

// Players.
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(), // never the real password
    // "player" for everyone. "admin" can ONLY be set by running SQL on the database:
  // there is deliberately no page, form or action in the app that changes this.
  role: text("role", { enum: ["player", "admin"] }).notNull().default("player"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  // Both empty = a normal account. Both set = suspended (lib/admin/users.ts).
  bannedAt: timestamp("banned_at", { withTimezone: true }),
  banReason: text("ban_reason", { enum: banReasons }),
},
// The database itself refuses any other role, even from a typo in hand-written SQL.
(table) => [
  check("users_role_check", sql`${table.role} in ('player', 'admin')`),
  // A suspension always has a reason, and an admin can never be suspended, whatever the app does.
  check("users_ban_check", sql`(${table.bannedAt} is null) = (${table.banReason} is null)`),
  check(
    "users_ban_reason_check",
    sql`${table.banReason} in ('harassment', 'inappropriate_content', 'cheating', 'report_abuse', 'spam', 'underage', 'other')`,
  ),
  check("users_admin_not_banned_check", sql`${table.role} <> 'admin' or ${table.bannedAt} is null`),
],
);

// Who is logged in. The id is a HASH of the token in the player's cookie,
// so a leaked database can't be used to log in as anyone.
export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    // When this session last passed two-factor (admins only). A new login starts with none.
    mfaVerifiedAt: timestamp("mfa_verified_at", { withTimezone: true }),
});
  

// Hints a player has bought. One row per player, case and hint.
export const hintPurchases = pgTable(
  "hint_purchases",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    caseId: text("case_id").notNull(),
    hintId: text("hint_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.caseId, table.hintId] })],
);

// Every answer a player submits, with its score.
export const submissions = pgTable(
  "submissions",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  caseId: text("case_id").notNull(),
  whoAnswer: text("who_answer").notNull(),
  whereAnswer: text("where_answer").notNull(),
  whyAnswer: text("why_answer").notNull(),
  whoPoints: integer("who_points").notNull(),
  whyPoints: integer("why_points").notNull(),
  wherePoints: integer("where_points").notNull(),
  hintPenalty: integer("hint_penalty").notNull(),
  total: integer("total").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
},
// Speeds up "each player's first attempt at each case" for the leaderboard and profile.
(table) => [index("submissions_user_case_time_idx").on(table.userId, table.caseId, table.createdAt)],
);

// Questions players ask suspects, and the suspects' replies.
export const interrogationMessages = pgTable(
  "interrogation_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    caseId: text("case_id").notNull(),
    suspectId: text("suspect_id").notNull(),
    role: text("role", { enum: ["player", "suspect"] }).notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("interrogation_user_case_time_idx").on(table.userId, table.caseId, table.createdAt)],
);


// Rate limiting: how many times each key (for example "login-ip:1.2.3.4") was used in the current window.
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});


// Security events for the admin dashboard. Only WHAT happened and WHEN: never passwords, and never
// anything a player typed. Deleted after 30 days by the hourly clean-up (lib/cleanup.ts).
export const securityEventTypes = [
  "login_failed",
  "login_success",
  "signup",
  "rate_limited",
  "delete_password_wrong",
  "account_deleted",
  "wellbeing_flag",
  "ai_unavailable",
  "admin_view",
  "mfa_enabled",
  "mfa_success",
  "mfa_failed",
  "mfa_recovery_used",
  "breach_check_unavailable",
  "community_submitted",
  "community_approved",
  "community_rejected",
  "community_removed",
  "community_reported",
  "community_reports_dismissed",
  "community_paused",
  "community_restored",
  "login_banned",
  "user_banned",
  "user_unbanned",
  "user_deleted",
  "data_downloaded",
  "download_password_wrong",
] as const;
export type SecurityEventType = (typeof securityEventTypes)[number];

export const securityEvents = pgTable(
  "security_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type", { enum: securityEventTypes }).notNull(),
    // Kept if the account is deleted, but no longer linked to anyone.
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    ipHash: text("ip_hash"), // keyed hash, same as the rate limiter; never the real IP
    detail: text("detail"), // a short label from OUR code (e.g. "login-ip"), never player text
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("security_events_time_idx").on(table.createdAt),
    index("security_events_type_time_idx").on(table.type, table.createdAt),
  ],
).enableRLS();

// AI usage per day, per feature, per model: just counts, no personal data. Used to estimate cost
// on the admin dashboard. Deleted after 90 days by the hourly clean-up.
export const aiUsage = pgTable(
  "ai_usage",
  {
    day: date("day").notNull(),
    feature: text("feature", { enum: ["judge", "suspect", "community"] }).notNull(),
    model: text("model").notNull(), // the model that actually answered (a fallback model can step in)
    calls: integer("calls").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(), // includes the model's thinking, which is billed as output
  },
  (table) => [primaryKey({ columns: [table.day, table.feature, table.model] })],
).enableRLS();

// Two-factor login for admins. The secret is encrypted (lib/auth/mfa.ts), never stored as plain text.
export const adminMfa = pgTable("admin_mfa", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  secretEncrypted: text("secret_encrypted").notNull(),
  enabledAt: timestamp("enabled_at", { withTimezone: true }), // empty = setup started but not finished
  lastUsedStep: integer("last_used_step").notNull().default(0), // stops the same code being used twice
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

// One-time recovery codes, for a lost phone. Only their hashes are stored.
export const adminRecoveryCodes = pgTable(
  "admin_recovery_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (table) => [index("admin_recovery_codes_user_idx").on(table.userId)],
).enableRLS();

// What admins did to accounts: who, what, to whom and when. Written in the same transaction as the
// action itself (unlike security_events, which is best effort). The app only ever adds rows here.
export const adminActionTypes = ["ban", "unban", "delete"] as const;

export const adminActions = pgTable(
  "admin_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Both are kept if the account is deleted, but no longer linked to anyone.
    adminId: uuid("admin_id").references(() => users.id, { onDelete: "set null" }),
    targetUserId: uuid("target_user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action", { enum: adminActionTypes }).notNull(),
    reason: text("reason", { enum: banReasons }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("admin_actions_action_check", sql`${table.action} in ('ban', 'unban', 'delete')`),
    index("admin_actions_time_idx").on(table.createdAt),
    index("admin_actions_target_idx").on(table.targetUserId, table.createdAt),
  ],
).enableRLS();

// ---------- Community cases (Step 30) ----------

// draft: only the author sees it. pending: waiting for an admin. published: anyone logged in can play it.
// rejected: sent back to the author with a reason. removed: taken down by an admin.
// "paused": hidden automatically after several reports, until an admin restores or removes it.
export const communityCaseStatuses = ["draft", "pending", "published", "paused", "rejected", "removed"] as const;

// The PUBLIC part of a player-made case. Its secret part lives in a separate table, so a query
// for players can't pick up the answer by accident.
export const communityCases = pgTable(
  "community_cases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }), // deleting an account deletes its cases
    status: text("status", { enum: communityCaseStatuses }).notNull().default("draft"),
    content: jsonb("content").$type<CommunityCaseContent>().notNull(), // checked by lib/community/validate.ts
    reviewNote: text("review_note"), // why an admin rejected or removed it (shown to the author)
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (table) => [
    // The database itself refuses any other status.
    check("community_cases_status_check", sql`${table.status} in ('draft', 'pending', 'published', 'paused', 'rejected', 'removed')`),
    index("community_cases_author_idx").on(table.authorId),
    index("community_cases_status_idx").on(table.status, table.publishedAt),
  ],
).enableRLS();

// The SECRET part: culprit, location, motive, marking guide and the full story. Server only.
export const communityCaseSolutions = pgTable("community_case_solutions", {
  caseId: uuid("case_id")
    .primaryKey()
    .references(() => communityCases.id, { onDelete: "cascade" }),
  solution: jsonb("solution").$type<CommunityCaseSecret>().notNull(),
}).enableRLS();

// Why a player reported a community case. Shown to admins only, never to the author.
export const reportReasons = [
  "real_person",
  "hateful",
  "sexual",
  "personal_details",
  "spam",
  "broken",
  "judge_trick",
  "other",
] as const;
export type ReportReason = (typeof reportReasons)[number];

// Players' reports about published community cases. Who reported is never shown to the author.
export const communityReports = pgTable(
  "community_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    caseId: uuid("case_id")
      .notNull()
      .references(() => communityCases.id, { onDelete: "cascade" }), // deleting a case deletes its reports
    // Kept if the reporter deletes their account, but no longer linked to them.
    reporterId: uuid("reporter_id").references(() => users.id, { onDelete: "set null" }),
    reason: text("reason", { enum: reportReasons }).notNull(),
    note: text("note"), // optional, at most 300 characters (checked in lib/community/report.ts)
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }), // set when an admin deals with it (Step 31b)
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [
        // One OPEN report per player per case, enforced by the database even if two requests arrive
    // together. Once an admin deals with it, the player may report the case again if it changes.
    uniqueIndex("community_reports_open_reporter_idx")
      .on(table.caseId, table.reporterId)
      .where(sql`${table.resolvedAt} is null`),
    check(
      "community_reports_reason_check",
      sql`${table.reason} in ('real_person', 'hateful', 'sexual', 'personal_details', 'spam', 'broken', 'judge_trick', 'other')`,
    ),
    check("community_reports_note_length_check", sql`char_length(${table.note}) <= 300`),
    index("community_reports_open_idx").on(table.caseId, table.resolvedAt),
  ],
).enableRLS();
