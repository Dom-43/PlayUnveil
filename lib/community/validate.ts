import { z } from "zod";
import type { Evidence, EvidenceType, Location, Suspect } from "../case-types";

// Every limit in one place, so the editor can show them too.
export const LIMITS = {
  suspects: 6,
  evidence: 15,
  locations: 6,
  inputBytes: 100_000, // a full case is far smaller; anything bigger is refused before checking
} as const;

const EVIDENCE_TYPES = ["statement", "document", "photo", "email", "chat_log", "system_log", "object"] as const satisfies readonly EvidenceType[];

// Characters that can make text look different from what it really says (right-to-left overrides,
// invisible zero-width characters), and control characters other than new lines and tabs.
export const HIDDEN_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/;
// Links and email addresses: no use in a mystery, and the main tools of spam and scams.
export const LINK_OR_EMAIL = /https?:\/\/|www\.|[\w.+-]+@[\w-]+\.[\w.]+|\b[\w-]+\.(com|net|org|io|app|co|xyz|ru|gg|ly|me|info|biz)\b/i;

// Text the author types. Tidied (line endings, outside spaces), then checked.
function text(min: number, max: number, { oneLine = false } = {}) {
  return z
    .string()
    .transform((value) => value.replace(/\r\n?/g, "\n").trim())
    .pipe(
      z
        .string()
        .min(min, { error: min === 1 ? "can't be empty" : `needs at least ${min} characters` })
        .max(max, { error: `can be at most ${max} characters` })
        .refine((value) => !HIDDEN_CHARACTERS.test(value), { error: "contains hidden or control characters" })
        .refine((value) => !LINK_OR_EMAIL.test(value), { error: "can't contain links or email addresses" })
        .refine((value) => !oneLine || !value.includes("\n"), { error: "must be on one line" }),
    );
}
// A position in one of the case's own lists (suspect 0, 1, 2...). The server makes every id from
// these, so an author can never choose an id.
const position = z.number().int().min(0).max(LIMITS.evidence);

const draftSchema = z
  .strictObject({
    title: text(3, 80, { oneLine: true }),
    setting: text(0, 60, { oneLine: true }),
    summary: text(0, 300),
    briefing: text(0, 2000),
    difficulty: z.enum(["easy", "medium", "hard"]),
    whereQuestion: text(0, 120, { oneLine: true }),
    suspects: z
      .array(
        z.strictObject({
          name: text(1, 60, { oneLine: true }),
          age: z.number().int().min(1).max(120),
          occupation: text(0, 60, { oneLine: true }),
          relationshipToVictim: text(0, 80, { oneLine: true }),
          alibi: text(0, 500),
          description: text(0, 600),
        }),
      )
      .max(LIMITS.suspects, { error: `at most ${LIMITS.suspects} suspects` }),
    evidence: z
      .array(
        z.strictObject({
          title: text(1, 80, { oneLine: true }),
          type: z.enum(EVIDENCE_TYPES),
          content: text(1, 2000),
          relatedSuspects: z.array(position).max(LIMITS.suspects),
        }),
      )
      .max(LIMITS.evidence, { error: `at most ${LIMITS.evidence} pieces of evidence` }),
    locations: z
      .array(z.strictObject({ name: text(1, 60, { oneLine: true }), description: text(0, 300) }))
      .max(LIMITS.locations, { error: `at most ${LIMITS.locations} locations` }),
    solution: z.strictObject({
      culprit: position.nullable(),
      location: position.nullable(),
      motive: text(0, 300),
      explanation: text(0, 3000),
      whyGuide: text(0, 600),
    }),
  })
  // Every position must point at something that really exists in this case.
  .superRefine((draft, ctx) => {
    const { culprit, location } = draft.solution;
    if (culprit !== null && culprit >= draft.suspects.length) {
      ctx.addIssue({ code: "custom", path: ["solution", "culprit"], message: "isn't one of the suspects" });
    }
    if (location !== null && location >= draft.locations.length) {
      ctx.addIssue({ code: "custom", path: ["solution", "location"], message: "isn't one of the locations" });
    }
    draft.evidence.forEach((item, i) => {
      if (item.relatedSuspects.some((s) => s >= draft.suspects.length)) {
        ctx.addIssue({ code: "custom", path: ["evidence", i, "relatedSuspects"], message: "names a suspect that doesn't exist" });
      }
      if (new Set(item.relatedSuspects).size !== item.relatedSuspects.length) {
        ctx.addIssue({ code: "custom", path: ["evidence", i, "relatedSuspects"], message: "lists a suspect twice" });
      }
    });
  });

// What the editor sends and receives: lists, with positions instead of ids.
export type CaseDraft = z.input<typeof draftSchema>;

// PUBLIC: shown to players. Same shapes as the built-in cases.
export type CommunityCaseContent = {
  title: string;
  setting: string;
  summary: string;
  briefing: string;
  difficulty: "easy" | "medium" | "hard";
  whereQuestion: string;
  suspects: Suspect[];
  evidence: Evidence[];
  locations: Location[];
};
// SECRET: server only, never sent to players.
export type CommunityCaseSecret = {
  culpritId: string | null;
  locationId: string | null;
  motive: string;
  explanation: string;
  whyGuide: string; // the author's marking guide for the motive (untrusted text when given to the AI)
};

export type ParseResult =
  | { ok: true; content: CommunityCaseContent; secret: CommunityCaseSecret }
  | { ok: false; error: string };

// "suspects.1.name" -> "Suspect 2, name". Used to tell the author exactly what to fix.
function describePath(path: PropertyKey[]): string {
  const names: Record<string, string> = { suspects: "Suspect", evidence: "Evidence", locations: "Location" };
  const parts: string[] = [];
  for (let i = 0; i < path.length; i++) {
    const key = String(path[i]);
    if (key in names && typeof path[i + 1] === "number") {
      parts.push(`${names[key]} ${Number(path[i + 1]) + 1}`);
      i++;
    } else if (key !== "solution") {
      parts.push(key.replace(/([A-Z])/g, " $1").toLowerCase());
    }
  }
  return parts.join(", ") || "The case";
}

// Checks a draft from the editor and turns it into what is stored. Never trust the input:
// it comes from the browser, which the author controls completely.
export function parseCaseDraft(input: unknown): ParseResult {
  let size: number;
  try {
    size = JSON.stringify(input)?.length ?? 0;
  } catch {
    return { ok: false, error: "That case couldn't be read." };
  }
  if (size > LIMITS.inputBytes) {
    return { ok: false, error: "That case is too big." };
  }

  const result = draftSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = describePath(issue.path);
    const message = issue.code === "custom" || issue.message.includes(" ") ? issue.message : "isn't valid";
    return { ok: false, error: `${where.charAt(0).toUpperCase()}${where.slice(1)}: ${message}.` };
  }

  const draft = result.data;
  const suspectId = (i: number) => `s${i + 1}`;
  const locationId = (i: number) => `l${i + 1}`;
  const content: CommunityCaseContent = {
    title: draft.title,
    setting: draft.setting,
    summary: draft.summary,
    briefing: draft.briefing,
    difficulty: draft.difficulty,
    whereQuestion: draft.whereQuestion,
    suspects: draft.suspects.map((s, i) => ({ id: suspectId(i), ...s })),
    evidence: draft.evidence.map((e, i) => ({
      id: `e${i + 1}`,
      title: e.title,
      type: e.type,
      content: e.content,
      relatedSuspectIds: e.relatedSuspects.map(suspectId),
    })),
    locations: draft.locations.map((l, i) => ({ id: locationId(i), ...l })),
  };
  const secret: CommunityCaseSecret = {
    culpritId: draft.solution.culprit === null ? null : suspectId(draft.solution.culprit),
    locationId: draft.solution.location === null ? null : locationId(draft.solution.location),
    motive: draft.solution.motive,
    explanation: draft.solution.explanation,
    whyGuide: draft.solution.whyGuide,
  };
  return { ok: true, content, secret };
}

// What still has to be filled in before a draft can be sent for review. Empty = ready.
export function completenessProblems(content: CommunityCaseContent, secret: CommunityCaseSecret): string[] {
  const problems: string[] = [];
  if (content.setting.length < 3) problems.push("Add a setting (when and where it happens).");
  if (content.summary.length < 20) problems.push("Write a summary of at least 20 characters.");
  if (content.briefing.length < 50) problems.push("Write a briefing of at least 50 characters.");
  if (content.whereQuestion.length < 5) problems.push('Add the "where" question.');
  if (content.suspects.length < 2) problems.push("Add at least 2 suspects.");
  if (content.suspects.some((s) => !s.alibi || !s.description)) problems.push("Give every suspect an alibi and a description.");
  if (content.evidence.length < 3) problems.push("Add at least 3 pieces of evidence.");
  if (content.locations.length < 2) problems.push("Add at least 2 locations.");
  if (!secret.culpritId) problems.push("Choose who did it.");
  if (!secret.locationId) problems.push("Choose where it happened.");
  if (secret.motive.length < 5) problems.push("Write the motive.");
  if (secret.whyGuide.length < 10) problems.push("Write a marking guide for the motive.");
  if (secret.explanation.length < 30) problems.push("Write the full explanation (at least 30 characters).");
  return problems;
}

// Turns a stored case back into what the editor shows. Only for the case's own author.
export function toDraft(content: CommunityCaseContent, secret: CommunityCaseSecret): CaseDraft {
  const index = (id: string | null) => (id === null ? null : Number(id.slice(1)) - 1);
  return {
    title: content.title,
    setting: content.setting,
    summary: content.summary,
    briefing: content.briefing,
    difficulty: content.difficulty,
    whereQuestion: content.whereQuestion,
    suspects: content.suspects.map(({ name, age, occupation, relationshipToVictim, alibi, description }) => ({
      name,
      age,
      occupation,
      relationshipToVictim,
      alibi,
      description,
    })),
    evidence: content.evidence.map((e) => ({
      title: e.title,
      type: e.type,
      content: e.content,
      relatedSuspects: e.relatedSuspectIds.map((id) => Number(id.slice(1)) - 1),
    })),
    locations: content.locations.map(({ name, description }) => ({ name, description })),
    solution: {
      culprit: index(secret.culpritId),
      location: index(secret.locationId),
      motive: secret.motive,
      explanation: secret.explanation,
      whyGuide: secret.whyGuide,
    },
  };
}
