import type { PublicCase } from "../case-types";
import { midnightTransfer } from "./midnight-transfer";
import { tipJar } from "./tip-jar";

// Every playable case. Only PUBLIC data lives here.
// The public copy of Unveil ships two sample cases. The real cases are not published.
export const allCases: PublicCase[] = [tipJar, midnightTransfer];


export function getPublicCase(id: string): PublicCase | undefined {
  return allCases.find((c) => c.id === id);
}


// Practice cases are open to everyone; ranked cases need an account.
// Checked on the server for every page and action, not just by hiding links.
export function canPlay(caseFile: PublicCase, loggedIn: boolean): boolean {
  return caseFile.access === "guest" || loggedIn;
}

// Only these cases count towards the leaderboard.
export const rankedCaseIds = allCases.filter((c) => c.access === "members").map((c) => c.id);
