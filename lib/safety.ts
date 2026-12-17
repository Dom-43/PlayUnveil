// Player safety: spotting when a REAL player (not a character in the story) may be at risk.
// This is the first, instant check, run before any AI is called. The AI is the second check.
//
// Only first-person phrases are listed, because a detective game is full of normal sentences
// like "he faked a suicide" or "she wanted to kill him" that must NOT trigger this.
const FIRST_PERSON_RISK = [
    /\b(?:kill|hurt|harm|cut|end)(?:ing)?\s+myself\b/i,
    /\bend(?:ing)?\s+my\s+(?:own\s+)?life\b/i,
    /\bi\s*(?:'?m|am|feel|felt)\s+(?:so\s+|really\s+|very\s+)?suicidal\b/i,
    /\bi\s+(?:just\s+|really\s+)?(?:want|wish|wanna)\s+(?:to\s+)?(?:die|be\s+dead|not\s+be\s+(?:alive|here))\b/i,
    /\bi\s*(?:'?m|am)\s+(?:going\s+to|gonna)\s+end\s+it\s+all\b/i,
    /\bno\s+reason\s+(?:for\s+me\s+)?to\s+(?:live|keep\s+going)\b/i,
  ];
  
  export function mentionsSelfHarm(text: string): boolean {
    // Straighten curly apostrophes (I’m) so they match too.
    const normalised = text.replaceAll("\u2019", "'");
    return FIRST_PERSON_RISK.some((pattern) => pattern.test(normalised));
  }
  