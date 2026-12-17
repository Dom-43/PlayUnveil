import type { PublicCase } from "../case-types";

// SAMPLE RANKED CASE for the public copy of Unveil. The real cases are not published.
// PUBLIC part: safe to send to the browser. The answer lives in midnight-transfer.solution.ts.

export const midnightTransfer: PublicCase = {
  id: "midnight-transfer",
  title: "The Midnight Transfer",
  setting: "Present day",
  summary: "Just after midnight, $5,000 leaves a small charity's bank account. Who sent it?",
  briefing:
    "At 00:04 on Thursday, $5,000 was transferred from the Riverside Food Bank's account to an unknown account. " +
    "The transfer was made from the treasurer's online banking login, with the correct password. " +
    "Work out who made the transfer, why, and where it was made from.",
  difficulty: "medium",
  access: "members",
  whereQuestion: "Where was the transfer made from?",

  suspects: [
    {
      id: "adeyemi",
      name: "Ruth Adeyemi",
      age: 58,
      occupation: "Treasurer",
      relationshipToVictim: "Manages the charity's money",
      alibi: "Says she was asleep at home by 10pm.",
      description: "Careful and well respected. The only person meant to know the banking password.",
    },
    {
      id: "marsh",
      name: "Leo Marsh",
      age: 31,
      occupation: "Volunteer",
      relationshipToVictim: "Looks after the charity's computers",
      alibi: "Says he was at home playing games online all night.",
      description: "Helpful and good with technology. Repaired Ruth's laptop last week.",
    },
    {
      id: "petrov",
      name: "Ivan Petrov",
      age: 49,
      occupation: "Director",
      relationshipToVictim: "Runs the charity",
      alibi: "Says he was on a night flight back from a conference.",
      description: "Ambitious and under pressure to grow donations.",
    },
  ],

  locations: [
    { id: "office", name: "The charity office", description: "A shared office with its own Wi-Fi." },
    { id: "ruth-home", name: "Ruth's home", description: "Where Ruth usually does the banking." },
    { id: "library", name: "The public library", description: "Has public computers and free Wi-Fi." },
  ],

  evidence: [
    {
      id: "bank-log",
      title: "Bank login record",
      type: "system_log",
      content: "00:01 login user=treasurer ip=203.0.113.25 (registered to: Riverside Food Bank office)\n00:04 transfer $5,000",
      relatedSuspectIds: [],
    },
    {
      id: "alarm-log",
      title: "Office alarm log",
      type: "system_log",
      content: "23:51 alarm off, code 0412 (MARSH)\n00:19 alarm on, code 0412 (MARSH)",
      relatedSuspectIds: ["marsh"],
    },
    {
      id: "repair-note",
      title: "Ruth's statement",
      type: "statement",
      content: "Leo fixed my laptop last week. He asked for my passwords so he could check everything still worked.",
      relatedSuspectIds: ["adeyemi", "marsh"],
    },
    {
      id: "audit-email",
      title: "Email from the auditor",
      type: "email",
      content: "To all volunteers: the annual petty cash audit is this Friday. Early checks show about $800 missing from the cash box.",
      relatedSuspectIds: [],
    },
    {
      id: "boarding-pass",
      title: "Ivan's boarding pass",
      type: "document",
      content: "Flight departed 22:40, landed 06:15.",
      relatedSuspectIds: ["petrov"],
    },
  ],

  hints: [
    { id: "hint-who", part: "who", cost: 10 },
    { id: "hint-why", part: "why", cost: 5 },
    { id: "hint-where", part: "where", cost: 5 },
  ],

  points: { who: 50, why: 30, where: 20 },
};
