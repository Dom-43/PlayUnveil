import "server-only";
import type { CaseSolution } from "../case-types";

// SECRET part of the sample case: server only. Never import this file into a page or component
// that runs in the browser, or players can read the answer in their developer tools.

export const tipJarSolution: CaseSolution = {
  caseId: "tip-jar",
  culpritId: "ortiz",
  locationId: "back-office",
  motive: "Sam's rent was three weeks overdue and his landlord threatened eviction, so he took the tips to pay it.",
  explanation:
    "Sam said he went home at 10pm, but his key fob unlocked the back door again at 23:40. " +
    "At 23:52 someone deleted that hour of footage from the recorder's own screen in the back office, using the admin " +
    "password on the sticky note. There were no app or cloud logins, which rules out Nina's phone and Owen's portal, " +
    "and Owen was signed off at another client until 01:10. Sam's landlord had threatened eviction over overdue rent.",
  markingGuide: {
    who: "Correct only if the answer names Sam Ortiz, the barista. Any other suspect scores 0.",
    why:
      "Full marks if the answer says he needed money for overdue rent or to avoid eviction. " +
      "Half marks for just 'money' or 'he needed cash' without the rent. Zero for anything else.",
    where: "Full marks for the back office / the recorder's own screen. Zero for the phone app or the cloud portal.",
  },
  hints: [
    { id: "hint-who", part: "who", cost: 10, text: "Compare each person's story with the key fob log." },
    { id: "hint-why", part: "why", cost: 5, text: "Someone had a deadline on Monday." },
    { id: "hint-where", part: "where", cost: 5, text: "The recorder log says where the delete came from, and which logins didn't happen." },
  ],
};
