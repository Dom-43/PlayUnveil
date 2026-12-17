// Offline tests for lib/community/validate.ts (no network, no database). Run: npm run test:community
const { parseCaseDraft, completenessProblems, toDraft, LIMITS } = await import("../lib/community/validate.ts");

let passed = 0;
let failed = 0;
function check(name, ok) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
}
const clone = (value) => structuredClone(value);
const refused = (input) => parseCaseDraft(input).ok === false;
const errorOf = (input) => {
  const result = parseCaseDraft(input);
  return result.ok ? "" : result.error;
};

const suspect = (name) => ({
  name,
  age: 40,
  occupation: "Librarian",
  relationshipToVictim: "Colleague",
  alibi: "Says she was at home all evening.",
  description: "Quiet, careful and very organised.",
});
const full = {
  title: "The Missing Manuscript",
  setting: "Hobart, 1952",
  summary: "A priceless manuscript vanishes from the town library overnight.",
  briefing: "The head librarian found the glass case open at 7am. Nothing else was taken, and the door was locked.",
  difficulty: "medium",
  whereQuestion: "Where was the manuscript hidden?",
  suspects: [suspect("Ada Price"), suspect("Ben Cole"), suspect("Cora Hill")],
  evidence: [
    { title: "Visitor log", type: "document", content: "Ben signed in at 6pm and never signed out.", relatedSuspects: [1] },
    { title: "Key register", type: "document", content: "Ada borrowed the case key on Tuesday.", relatedSuspects: [0] },
    { title: "Torn ticket", type: "object", content: "A tram ticket found by the case.", relatedSuspects: [] },
  ],
  locations: [
    { name: "Reading room", description: "Long tables and green lamps." },
    { name: "Basement archive", description: "Damp, dark and rarely used." },
  ],
  solution: {
    culprit: 1,
    location: 1,
    motive: "He owed money to a collector who wanted the manuscript.",
    explanation: "Ben stayed after closing, used a copied key and hid the manuscript in the basement archive.",
    whyGuide: "Full marks for a debt or payment from a collector. Half marks for just 'money'.",
  },
};

// ---------- A complete case ----------
const ok = parseCaseDraft(clone(full));
check("A complete case is accepted", ok.ok === true);
check("It has nothing left to fill in", ok.ok && completenessProblems(ok.content, ok.secret).length === 0);
check("Ids are made by the server (s1, e1, l1)", ok.ok && ok.content.suspects[1].id === "s2" && ok.content.evidence[0].id === "e1" && ok.content.locations[1].id === "l2");
check("Evidence links use those ids", ok.ok && ok.content.evidence[0].relatedSuspectIds[0] === "s2");
check("The answer is in the secret part", ok.ok && ok.secret.culpritId === "s2" && ok.secret.locationId === "l2");
const publicText = ok.ok ? JSON.stringify(ok.content) : "";
check("The public part holds no culprit, motive, guide or explanation", ok.ok && !/culprit|motive|whyGuide|explanation|collector|copied key/i.test(publicText));
check("Saving and reopening gives the same case back", ok.ok && JSON.stringify(toDraft(ok.content, ok.secret)) === JSON.stringify(full));

// ---------- Drafts ----------
const empty = { ...clone(full), setting: "", summary: "", briefing: "", whereQuestion: "", suspects: [], evidence: [], locations: [], solution: { culprit: null, location: null, motive: "", explanation: "", whyGuide: "" } };
const draft = parseCaseDraft(empty);
check("An unfinished draft can be saved", draft.ok === true);
check("...but lists what's missing before review", draft.ok && completenessProblems(draft.content, draft.secret).length >= 10);
check("A draft still needs a title", refused({ ...clone(empty), title: "" }));

// ---------- Fields the author must not control ----------
check("An extra top-level field is refused (status)", refused({ ...clone(full), status: "published" }));
check("An extra top-level field is refused (authorId)", refused({ ...clone(full), authorId: "someone-else" }));
const withId = clone(full);
withId.suspects[0].id = "admin";
check("A suspect id chosen by the author is refused", refused(withId));
check("__proto__ from JSON is refused, not merged", refused(JSON.parse(JSON.stringify(full).replace('"title"', '"__proto__":{"isAdmin":true},"title"'))));

// ---------- Positions must point at real things ----------
const set = (path, value) => {
  const copy = clone(full);
  let target = copy;
  for (const key of path.slice(0, -1)) target = target[key];
  target[path.at(-1)] = value;
  return copy;
};
check("Culprit past the end of the list is refused", refused(set(["solution", "culprit"], 3)));
check("Negative culprit is refused", refused(set(["solution", "culprit"], -1)));
check("Culprit as text is refused", refused(set(["solution", "culprit"], "1")));
check("Culprit 1.5 is refused", refused(set(["solution", "culprit"], 1.5)));
check("Location past the end is refused", refused(set(["solution", "location"], 2)));
check("Evidence naming a missing suspect is refused", refused(set(["evidence", 0, "relatedSuspects"], [5])));
check("Evidence naming a suspect twice is refused", refused(set(["evidence", 0, "relatedSuspects"], [1, 1])));

// ---------- Size limits ----------
check(`More than ${LIMITS.suspects} suspects is refused`, refused(set(["suspects"], Array.from({ length: 7 }, (_, i) => suspect(`Person ${i}`)))));
check(`More than ${LIMITS.evidence} pieces of evidence is refused`, refused(set(["evidence"], Array.from({ length: 16 }, () => clone(full.evidence[2])))));
check(`More than ${LIMITS.locations} locations is refused`, refused(set(["locations"], Array.from({ length: 7 }, () => clone(full.locations[0])))));
check("A 61-character name is refused", refused(set(["suspects", 0, "name"], "A".repeat(61))));
check("A 2,001-character evidence text is refused", refused(set(["evidence", 0, "content"], "x".repeat(2001))));
check("A huge input is refused before checking", errorOf({ ...clone(full), padding: "x".repeat(LIMITS.inputBytes) }) === "That case is too big.");
check("Age 0, 121, 30.5 and NaN are refused", [0, 121, 30.5, NaN].every((age) => refused(set(["suspects", 0, "age"], age))));
check("An unknown difficulty is refused", refused(set(["difficulty"], "impossible")));
check("An unknown evidence type is refused", refused(set(["evidence", 0, "type"], "script")));

// ---------- Not a case at all ----------
check("null, text, a list and a number are refused", [null, "case", [], 42, undefined].every(refused));
const loop = clone(full);
loop.self = loop;
check("A self-referencing object is refused without crashing", errorOf(loop) === "That case couldn't be read.");

// ---------- Text rules ----------
check("A right-to-left override character is refused", refused(set(["title"], "Innocent ‮txt.exe")));
check("A zero-width character is refused", refused(set(["suspects", 0, "name"], "Ad​a")));
check("A NUL control character is refused", refused(set(["briefing"], "Hello\u0000world, this is a long enough briefing.")));
const links = ["See http://evil.example", "go to www.example", "visit evil.com today", "email me at a.b@mail.example.org", "bit.ly/abc"];
check("Links and email addresses are refused", links.every((value) => refused(set(["evidence", 0, "content"], value))));
const normal = ["Mr. Smith left at 6 p.m.", "It weighed 3.5 kg.", "St. Mary's Church", "The score was 2-1.", "She said: \"Wait!\""];
check("Normal sentences with full stops are allowed", normal.every((value) => !refused(set(["evidence", 0, "content"], value))));
check("A line break in a title is refused", refused(set(["title"], "Two\nlines")));
const tidy = parseCaseDraft(set(["briefing"], "  Line one\r\nLine two, long enough to count as a briefing.  "));
check("Windows line endings and outside spaces are tidied", tidy.ok && tidy.content.briefing === "Line one\nLine two, long enough to count as a briefing.");
const html = parseCaseDraft(set(["evidence", 0, "content"], "<script>alert(1)</script><img src=x onerror=alert(1)>"));
check("HTML is kept as plain text (React shows it, never runs it)", html.ok && html.content.evidence[0].content.startsWith("<script>"));

// ---------- Error messages tell the author what to fix ----------
check("Errors name the exact field", errorOf(set(["suspects", 1, "name"], "B".repeat(61))) === "Suspect 2, name: can be at most 60 characters.");
check("Errors for the answer are clear", errorOf(set(["solution", "culprit"], 9)) === "Culprit: isn't one of the suspects.");

console.log(`\n${passed} of ${passed + failed} passed`);
process.exit(failed === 0 ? 0 : 1);
