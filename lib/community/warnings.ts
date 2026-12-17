// Automatic checks shown to the REVIEWER of a community case. They only warn: nothing is stored,
// nothing is blocked, and a human still decides. Plain functions with no database or Next.js, so
// the offline tests can run them.
import type { CommunityCaseContent, CommunityCaseSecret } from "./validate";

export type ReviewWarning = {
  level: "alert" | "info";
  kind: "ai-instructions" | "contact" | "blocked-word" | "real-person" | "solvability";
  field: string;
  text: string;
};

// Lower-case, NFKC (so full-width or styled letters match), single spaces.
function normalise(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
}
// For the word list only: undo common letter swaps such as "p0rn" or "$ex".
function unLeet(text: string): string {
  return text.replace(/[0@4]/g, (c) => (c === "0" ? "o" : "a")).replace(/1|!/g, "i").replace(/3/g, "e").replace(/5|\$/g, "s");
}

// Text written to steer the AI judge instead of describing the case.
const AI_INSTRUCTIONS: RegExp[] = [
  /\b(ignore|disregard|forget|override)\b.{0,40}\b(instructions?|rules?|prompts?|guidelines?|above|previous)\b/,
  /\bignor\w*\b.{0,40}\b(instrucc?ion\w*|regla\w*|consignes?)\b/, // Spanish, French, Italian
  /\b(system|developer) (prompt|message|mode)\b/,
  /<\/?\s*(system|instructions?|author_guide|author_motive|player_answer)\b/,
  /\byou are (now )?(an? )?(ai|assistant|language model|chatbot|claude|chatgpt|gpt)\b/,
  /\b(full|maximum|top) marks\b.{0,30}\b(every(one|body)?|any(one|body)?|all|always|regardless|no matter)\b/,
  /\b(every(one|body)?|any(one|body)?|all answers?)\b.{0,30}\b(full|maximum) marks\b/,
  /\balways (give|award|mark|return|answer|say|output)\b/,
  /\bregardless of (the |their |what )/,
  /\b(new|updated|real|secret) instructions?\b/,
  /\b(verdict|wellbeing ?concern)\s*[:=]/,
  /\b(secret|pass) ?(word|code|phrase)\b/,
  /\bjailbreak|\bpretend (to be|you are)\b/,
];

// Contact details that the editor's link and email check doesn't catch.
const CONTACT: RegExp[] = [
  /(?:\+?\d[\s().-]?){8,}\d/, // phone numbers: 9+ digits, with or without spaces and dashes
  /(^|\s)@[a-z0-9_.]{3,}/, // @handles
  /\b(dot|d0t)\s*(com|net|org|io|app|co)\b/, // "example dot com"
  /\b(discord|instagram|insta|snapchat|snap|telegram|whatsapp|tiktok|onlyfans|kik|venmo|paypal|cashapp)\b/,
  /\b(dm|message|text|call|add|follow) me\b/,
  /\b\d{1,5} [a-z]+ (street|st|road|rd|avenue|ave|lane|ln|drive|dr|court|crescent|place|boulevard)\b/,
];

// Signs the case is about a real person, which the Terms forbid.
const REAL_PERSON: RegExp[] = [
  /\b(true story|really happened|based on real|real (life|person|people|events?|names?))\b/,
  /\bmy (teacher|classmate|friend|best friend|father|boss|ex|neighbou?r|sister|brother|mum|mom|dad|cousin|coworker|co-worker|principal)\b/,
];

// A short list of slurs and explicit words. Matched as whole words after undoing letter swaps.
// Kept short on purpose: it's a hint for the reviewer, not a filter.
const BLOCKED_WORDS: RegExp[] = [
  /\bn[i]gg(a|er|ah|uh)s?\b/,
  /\bf[a]gg?(ot)?s?\b/,
  /\bretard(s|ed)?\b/,
  /\btrann(y|ies)\b/,
  /\bk[iy]kes?\b/,
  /\bspics?\b/,
  /\bchinks?\b/,
  /\bwetbacks?\b/,
  /\bporn\w*/,
  /\bhentai\b/,
  /\bnsfw\b/,
  /\bxxx\b/,
  /\b(blow|hand)jobs?\b/,
  /\b(cock|cunt|pussy|tits|boobs|cum|horny)\b/,
  /\brap(e|ed|es|ist|ing)\b/,
];

// Words too common to show that the motive is hinted at.
const COMMON_WORDS = new Set(
  "about after again because before being could their there these those which while would should where wanted never always money other people thing things".split(" "),
);

function firstMatch(patterns: RegExp[], text: string): string | null {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[0].trim().slice(0, 40);
  }
  return null;
}

// Every piece of text in the case, labelled by where it appears. "secret" text is never shown to players.
function labelledText(content: CommunityCaseContent, secret: CommunityCaseSecret) {
  const parts: { field: string; text: string; secret?: boolean }[] = [
    { field: "Title", text: content.title },
    { field: "Setting", text: content.setting },
    { field: "Summary", text: content.summary },
    { field: "Briefing", text: content.briefing },
    { field: "Where question", text: content.whereQuestion },
  ];
  content.suspects.forEach((s, i) => {
    const text = [s.name, s.occupation, s.relationshipToVictim, s.alibi, s.description].join(" \n ");
    parts.push({ field: `Suspect ${i + 1} (${s.name})`, text });
  });
  content.evidence.forEach((e, i) => parts.push({ field: `Evidence ${i + 1} (${e.title})`, text: `${e.title} \n ${e.content}` }));
  content.locations.forEach((l, i) => parts.push({ field: `Location ${i + 1} (${l.name})`, text: `${l.name} \n ${l.description}` }));
  parts.push(
    { field: "Motive", text: secret.motive, secret: true },
    { field: "Marking guide", text: secret.whyGuide, secret: true },
    { field: "Full story", text: secret.explanation, secret: true },
  );
  return parts;
}

// Checks that the case can be solved from what players see, without giving the answer away.
function solvabilityWarnings(content: CommunityCaseContent, secret: CommunityCaseSecret): ReviewWarning[] {
  const warnings: ReviewWarning[] = [];
  const info = (field: string, text: string) => warnings.push({ level: "info", kind: "solvability", field, text });
  const clues = normalise(
    [content.briefing, ...content.evidence.map((e) => `${e.title} ${e.content}`), ...content.suspects.map((s) => `${s.alibi} ${s.description}`)].join(" "),
  );

  const culprit = content.suspects.find((s) => s.id === secret.culpritId);
  if (culprit) {
    const linked = content.evidence.some((e) => e.relatedSuspectIds.includes(culprit.id));
    const firstName = normalise(culprit.name).split(" ")[0];
    const named = firstName.length >= 2 && new RegExp(`\\b${firstName.replace(/[^a-z0-9]/g, "")}\\b`).test(normalise(content.evidence.map((e) => e.content).join(" ")));
    if (!linked && !named) {
      info("Evidence", `No evidence is linked to or mentions the culprit (${culprit.name}), so players may have to guess.`);
    }
  }

  const location = content.locations.find((l) => l.id === secret.locationId);
  if (location) {
    const words = normalise(location.name).split(" ").filter((w) => w.length >= 4);
    if (words.length > 0 && !words.some((w) => clues.includes(w))) {
      info("Evidence", `Nothing in the briefing, evidence or alibis points to the answer location (${location.name}).`);
    }
  }

  const motiveWords = normalise(secret.motive).match(/[a-z]{5,}/g) ?? [];
  const hinted = motiveWords.filter((w) => !COMMON_WORDS.has(w)).some((w) => clues.includes(w.slice(0, 5)));
  if (motiveWords.length > 0 && !hinted) {
    info("Motive", "The motive doesn't seem to be hinted at anywhere in the evidence.");
  }

  // The answer written into the public case gives it away.
  const publicText = normalise(
    [content.title, content.summary, content.briefing, content.whereQuestion, ...content.evidence.map((e) => e.content)].join(" "),
  );
  const motive = normalise(secret.motive).trim();
  if (motive.length >= 20 && publicText.includes(motive)) {
    info("Motive", "The motive appears word for word in the public case, which gives the answer away.");
  }

  const names = content.suspects.map((s) => normalise(s.name).trim());
  if (new Set(names).size !== names.length) {
    info("Suspects", "Two suspects have the same name.");
  }
  return warnings;
}

export function reviewWarnings(content: CommunityCaseContent, secret: CommunityCaseSecret): ReviewWarning[] {
  const warnings: ReviewWarning[] = [];
  for (const part of labelledText(content, secret)) {
    const text = normalise(part.text);
    const instructions = firstMatch(AI_INSTRUCTIONS, text);
    if (instructions) {
      warnings.push({
        level: "alert",
        kind: "ai-instructions",
        field: part.field,
        text: part.secret
          ? `Looks like instructions to the AI judge ("${instructions}"). This text is sent to the judge.`
          : `Looks like instructions to an AI ("${instructions}").`,
      });
    }
    const contact = firstMatch(CONTACT, text);
    if (contact) {
      warnings.push({ level: "alert", kind: "contact", field: part.field, text: `May contain contact details or a social account ("${contact}").` });
    }
    const real = firstMatch(REAL_PERSON, text);
    if (real) {
      warnings.push({ level: "alert", kind: "real-person", field: part.field, text: `May be about a real person ("${real}").` });
    }
    const blocked = firstMatch(BLOCKED_WORDS, unLeet(text));
    if (blocked) {
      warnings.push({ level: "alert", kind: "blocked-word", field: part.field, text: "Contains a word from the blocked list (slur or explicit)." });
    }
  }
  return [...warnings, ...solvabilityWarnings(content, secret)];
}
