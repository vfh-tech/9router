// Weight helpers for the round-robin weights modal. Kept out of the page so the
// coercion and share maths can be unit-tested without a browser.

export const MAX_WEIGHT = 1000;

// Matches the server's coercion (normalizeComboWeights): Number(), then floor and
// clamp to 0..1000, with anything non-numeric falling back to 1. parseInt would
// read "1e3" as 1 and preview a share the gateway would not honour. A blank field
// means weight 1 here and 0 on the server, so `onBlur` normalises it to "1"
// before it can be saved.
export function parseWeight(raw) {
  const text = String(raw ?? "").trim();
  if (text === "") return 1;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? Math.min(MAX_WEIGHT, Math.max(0, Math.floor(parsed))) : 1;
}

// Largest-remainder rounding. Independent Math.round per row can total 99 or 101,
// which makes the share column look wrong exactly where it is the guarantee.
export function sharesFor(weights) {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (weight / total) * 100);
  const floored = exact.map((value) => Math.floor(value));
  let leftover = 100 - floored.reduce((sum, value) => sum + value, 0);
  const order = exact
    .map((value, index) => ({ index, remainder: value - floored[index] }))
    .sort((a, b) => b.remainder - a.remainder);
  const shares = [...floored];
  for (const { index } of order) {
    if (leftover <= 0) break;
    shares[index] += 1;
    leftover -= 1;
  }
  return shares;
}
