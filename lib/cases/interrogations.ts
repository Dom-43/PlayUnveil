import "server-only";
import type { CharacterSheet } from "../case-types";
import { tipJarSheets } from "./tip-jar.interrogation";

// How many questions a player may ask in each case, across all suspects.
export const QUESTIONS_PER_CASE = 10;


// Guests get a few one-off questions a day (per IP address), and suspects don't remember them.
export const GUEST_QUESTIONS_PER_DAY = 3;

const allSheets: CharacterSheet[] = [...tipJarSheets];

export function getCharacterSheet(caseId: string, suspectId: string): CharacterSheet | undefined {
  return allSheets.find((s) => s.caseId === caseId && s.suspectId === suspectId);
}

// Which suspects in a case can be questioned (safe to send to the browser: ids only).
export function getQuestionableSuspectIds(caseId: string): string[] {
  return allSheets.filter((s) => s.caseId === caseId).map((s) => s.suspectId);
}
