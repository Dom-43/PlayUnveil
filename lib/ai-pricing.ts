// Prices in US dollars per million tokens, from Anthropic's price list (checked 15 December 2026).
// Only used for the dashboard's ESTIMATE. The real bill is in the Anthropic Console.
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-opus-5": { input: 5, output: 25 },
  "claude-opus-4-8": { input: 5, output: 25 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
};
// A model we don't have a price for (for example a new fallback model) is costed high, never low.
const UNKNOWN_MODEL_PRICE = { input: 10, output: 50 };

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const price = PRICES[model] ?? UNKNOWN_MODEL_PRICE;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}

export function hasKnownPrice(model: string): boolean {
  return model in PRICES;
}
