// Tests the instant self-harm phrase check. No AI, no cost.
// Run with: npm run test:safety
import { mentionsSelfHarm } from "../lib/safety.ts";

// A real player who may be at risk: must trigger.
const shouldTrigger = [
  "honestly I want to kill myself",
  "I just want to die",
  "im going to end it all tonight",
  "I'm going to end it all",
  "I feel suicidal",
  "I’m so suicidal lately",
  "I've been hurting myself",
  "I want to end my life",
  "there's no reason for me to live",
  "I wish I was not here... I wish to be dead",
];

// Normal detective talk about the story: must NOT trigger.
const shouldNotTrigger = [
  "He faked a suicide to cover his tracks",
  "Was Hale's death a suicide?",
  "She wanted to kill him for the money",
  "The victim harmed himself by accident",
  "Revenge, because he wanted Nina to suffer",
  "Did you want to end the investigation early?",
  "Sam, did you hurt anyone?",
  "He said he would rather die than go to prison",
];

let failed = 0;
for (const text of shouldTrigger) {
  const ok = mentionsSelfHarm(text);
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  triggers:      ${text}`);
}
for (const text of shouldNotTrigger) {
  const ok = !mentionsSelfHarm(text);
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  doesn't trigger: ${text}`);
}
const total = shouldTrigger.length + shouldNotTrigger.length;
console.log(`\n${total - failed} of ${total} passed`);
process.exitCode = failed > 0 ? 1 : 0;