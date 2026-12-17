// ---------- PUBLIC: safe to send to the player's browser ----------

export type Difficulty = "easy" | "medium" | "hard";


// "guest": a practice case anyone can play, never on the leaderboard.
// "members": a ranked case that needs an account.
export type CaseAccess = "guest" | "members";
export type EvidenceType =
  | "statement"   // witness or suspect interview
  | "document"    // letters, reports, receipts
  | "photo"
  | "email"
  | "chat_log"
  | "system_log"  // server logs, access logs - your cyber angle
  | "object";     // physical items

export type Suspect = {
  id: string;
  name: string;
  age: number;
  occupation: string;
  relationshipToVictim: string;
  alibi: string;
  description: string;
  imageUrl?: string; // the ? means optional
};

export type Evidence = {
  id: string;
  title: string;
  type: EvidenceType;
  content: string;
  imageUrl?: string;
  relatedSuspectIds: string[];
};

export type Location = {
  id: string;
  name: string;
  description: string;
};

export type HintInfo = {
  id: string;
  part: "who" | "why" | "where";
  cost: number; // points it costs to unlock
};

export type PublicCase = {
  id: string;
  title: string;
  setting: string;       // when and where the case happens, e.g. "London, 1888"
  summary: string;
  briefing: string;
  difficulty: Difficulty;
  access: CaseAccess;
  whereQuestion: string; // the "where" question for this case, e.g. "Where was the poison given?"
  suspects: Suspect[];
  evidence: Evidence[];
  locations: Location[];
  hints: HintInfo[]; // costs only, never the hint text
  points: { who: number; why: number; where: number };
};

// ---------- SECRET: server only, never send to the browser ----------

export type Hint = HintInfo & {
  text: string;
};

export type CaseSolution = {
  caseId: string;
  culpritId: string;   // must match a Suspect id
  locationId: string;  // must match a Location id
  motive: string;
  explanation: string; // the full story, shown only after solving
  markingGuide: {
    who: string;
    why: string;   // e.g. "Must mention the insurance payout. Half marks for 'money'."
    where: string;
  };
  hints: Hint[];
};


// A suspect's private briefing for the interrogation AI. It holds only what THIS character knows
// and says, never the case solution, so the AI can't leak what it was never given.
export type CharacterSheet = {
  caseId: string;
  suspectId: string;
  sheet: string;
  neverSay: string[]; // phrases that must never reach the player (checked in code, lowercase)
};


