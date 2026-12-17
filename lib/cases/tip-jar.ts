import type { PublicCase } from "../case-types";

// SAMPLE CASE for the public copy of Unveil. The real cases are not published, so their answers stay secret.
// PUBLIC part: safe to send to the player's browser. The answer lives in tip-jar.solution.ts and must
// never be imported into a page or component that runs in the browser.

export const tipJar: PublicCase = {
  id: "tip-jar",
  title: "The Missing Tip Jar",
  setting: "Present day",
  summary: "A café's tip jar vanishes overnight, and the security footage from that hour has been deleted. Who took it?",
  briefing:
    "When Nina Park opened her café at 7am on Saturday, the tip jar was gone: about $300 from a busy week. " +
    "The back door was locked and nothing else was missing. The camera recorder kept everything except the hour " +
    "from 11pm to midnight, which someone deleted. Work out who took the jar, why, and where the footage was deleted from.",
  difficulty: "easy",
  access: "guest",
  whereQuestion: "Where was the footage deleted from?",

  suspects: [
    {
      id: "park",
      name: "Nina Park",
      age: 45,
      occupation: "Café owner",
      relationshipToVictim: "Owns the café and the camera system",
      alibi: "Says she locked up at 9:30pm and was at home all night.",
      description: "Hard-working and upset. Can watch the cameras from an app on her phone.",
    },
    {
      id: "ortiz",
      name: "Sam Ortiz",
      age: 26,
      occupation: "Barista",
      relationshipToVictim: "Works the late shift and has a key fob for the back door",
      alibi: "Says he finished cleaning at 10pm and went straight home.",
      description: "Friendly and popular with customers. Knows where the spare passwords are kept.",
    },
    {
      id: "blake",
      name: "Owen Blake",
      age: 38,
      occupation: "IT contractor",
      relationshipToVictim: "Installed the café's cameras and recorder",
      alibi: "Says he was setting up a network at another client's office until 1am.",
      description: "Busy and blunt. Has remote access to the recorder's cloud portal.",
    },
  ],

  locations: [
    { id: "back-office", name: "The back office", description: "Where the camera recorder and its screen are kept." },
    { id: "phone-app", name: "Nina's phone app", description: "The camera app on the owner's phone." },
    { id: "cloud-portal", name: "The installer's cloud portal", description: "The website Owen uses to manage his clients' recorders." },
  ],

  evidence: [
    {
      id: "door-log",
      title: "Back door key fob log",
      type: "system_log",
      content: "21:31 PARK lock\n22:02 ORTIZ lock\n23:40 ORTIZ unlock\n23:58 ORTIZ lock",
      relatedSuspectIds: ["park", "ortiz"],
    },
    {
      id: "recorder-log",
      title: "Camera recorder audit log",
      type: "system_log",
      content:
        "23:52 user=admin source=LOCAL CONSOLE action=delete range=23:00-00:00 cameras=all\n" +
        "No remote or app logins between 21:00 and 07:00.",
      relatedSuspectIds: [],
    },
    {
      id: "sticky-note",
      title: "Photo of the back office screen",
      type: "photo",
      content: "A sticky note on the recorder's screen reads: 'admin / cafe2024'. Staff say everyone knows it's there.",
      relatedSuspectIds: [],
    },
    {
      id: "invoice",
      title: "Owen Blake's job record",
      type: "document",
      content: "Client: Harbour Dental. On site 18:00 to 01:10, network installation. Signed off by the practice manager at 01:10.",
      relatedSuspectIds: ["blake"],
    },
    {
      id: "text-message",
      title: "Message on Sam's phone (shown voluntarily)",
      type: "chat_log",
      content: "[Fri 18:15] Landlord: Rent is now three weeks overdue. If it isn't paid by Monday I'm starting the eviction process.",
      relatedSuspectIds: ["ortiz"],
    },
  ],

  hints: [
    { id: "hint-who", part: "who", cost: 10 },
    { id: "hint-why", part: "why", cost: 5 },
    { id: "hint-where", part: "where", cost: 5 },
  ],

  points: { who: 50, why: 30, where: 20 },
};
