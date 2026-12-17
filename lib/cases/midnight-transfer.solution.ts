import "server-only";
import type { CaseSolution } from "../case-types";

// SECRET part of the sample ranked case: server only.

export const midnightTransferSolution: CaseSolution = {
  caseId: "midnight-transfer",
  culpritId: "marsh",
  locationId: "office",
  motive: "Leo had been taking money from the petty cash box and needed to cover the gap before Friday's audit.",
  explanation:
    "Leo saved Ruth's banking password while repairing her laptop. His alarm code shows him entering the office at 23:51, " +
    "and the bank login came from the office's own internet connection at 00:01. Ivan was on a flight. " +
    "With an audit on Friday about to reveal $800 missing from petty cash, Leo tried to cover it.",
  markingGuide: {
    who: "Correct only if the answer names Leo Marsh, the volunteer. Any other suspect scores 0.",
    why:
      "Full marks if the answer says he needed to cover money he'd taken before the audit. " +
      "Half marks for just 'money' or 'greed'. Zero for anything else.",
    where: "Full marks for the charity office. Zero for Ruth's home or the library.",
  },
  hints: [
    { id: "hint-who", part: "who", cost: 10, text: "Someone switched the office alarm off just before the login." },
    { id: "hint-why", part: "why", cost: 5, text: "What was about to happen on Friday?" },
    { id: "hint-where", part: "where", cost: 5, text: "Look up who the login's internet address belongs to." },
  ],
};
