export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Number of binary fraction digits needed to represent a double exactly. */
function fractionBits(w: number): number {
  let n = w;
  let k = 0;
  while (!Number.isInteger(n)) {
    n *= 2; // exact for doubles
    k++;
  }
  return k;
}

/** Exact BigInt value of w * 2^shift (shift >= fractionBits(w)). */
function scaled(w: number, shift: number): bigint {
  // Double stepwise: `2 ** k` would overflow to Infinity for subnormal weights (k > 1023).
  let n = w;
  let k = 0;
  while (!Number.isInteger(n)) {
    n *= 2;
    k++;
  }
  return BigInt(n) << BigInt(shift - k);
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const s of shares) {
    if (!s || typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weights must be finite and non-negative');
    }
  }

  // Exact integer arithmetic so rounding ties/losses are never affected by float error.
  const shift = Math.max(...shares.map((s) => fractionBits(s.weight)));
  const weights = shares.map((s) => scaled(s.weight, shift));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('total weight must be positive');

  const total = BigInt(totalCents);
  const parts = weights.map((w, index) => ({
    index,
    floor: (total * w) / sum,
    rem: (total * w) % sum,
  }));
  let left = total - parts.reduce((a, p) => a + p.floor, 0n);
  const order = [...parts].sort((a, b) =>
    a.rem === b.rem ? a.index - b.index : a.rem > b.rem ? -1 : 1,
  );
  const bonus = new Set<number>();
  for (const p of order) {
    if (left <= 0n) break;
    bonus.add(p.index);
    left--;
  }
  return shares.map((s, i) => ({
    id: s.id,
    cents: Number(parts[i].floor) + (bonus.has(i) ? 1 : 0),
  }));
}
