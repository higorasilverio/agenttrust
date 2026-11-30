export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Smallest k such that x * 2^k is an integer (x finite, non-negative). */
function scaleOf(x: number): number {
  let k = 0;
  let v = x;
  while (!Number.isInteger(v) && k < 1100) {
    v *= 2;
    k++;
  }
  return k;
}

/** Exact BigInt of x * 2^k (multiplying by powers of two is exact in doubles). */
function toScaled(x: number, k: number): bigint {
  let v = x;
  let rest = k;
  while (rest > 0) {
    const step = Math.min(rest, 500);
    v *= 2 ** step;
    rest -= step;
  }
  return BigInt(v);
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative whole number');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty list');
  }
  for (const s of shares) {
    if (typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a finite non-negative number');
    }
  }
  let k = 0;
  for (const s of shares) k = Math.max(k, scaleOf(s.weight));
  const weights = shares.map((s) => toScaled(s.weight, k));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('total weight must be positive');

  const total = BigInt(totalCents);
  const parts = weights.map((w, i) => ({
    i,
    base: (total * w) / sum,
    rem: (total * w) % sum,
  }));
  const left = Number(total - parts.reduce((a, p) => a + p.base, 0n));
  const order = [...parts].sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1));
  const extra = new Set(order.slice(0, left).map((p) => p.i));
  return parts.map((p) => ({
    id: shares[p.i].id,
    cents: Number(p.base) + (extra.has(p.i) ? 1 : 0),
  }));
}
