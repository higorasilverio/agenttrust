export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Splits a finite non-negative number into an integer and a power-of-two shift (w = m / 2^k), exactly. */
function toExact(w: number): { m: bigint; k: number } {
  let k = 0;
  let m = w;
  while (!Number.isInteger(m)) {
    m *= 2;
    k++;
  }
  return { m: BigInt(m), k };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative whole number');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must not be empty');
  }
  for (const s of shares) {
    if (typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weights must be finite and not negative');
    }
  }
  const exact = shares.map((s) => toExact(s.weight));
  const maxK = exact.reduce((a, e) => Math.max(a, e.k), 0);
  const weights = exact.map((e) => e.m << BigInt(maxK - e.k));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('total weight must be positive');

  const total = BigInt(totalCents);
  const parts = weights.map((w) => (total * w) / sum);
  const rems = weights.map((w) => (total * w) % sum);
  const left = Number(total - parts.reduce((a, b) => a + b, 0n));

  const order = shares
    .map((_, i) => i)
    .sort((a, b) => (rems[a] === rems[b] ? a - b : rems[a] > rems[b] ? -1 : 1));
  const extra = new Set(order.slice(0, left));

  return shares.map((s, i) => ({
    id: s.id,
    cents: Number(parts[i]) + (extra.has(i) ? 1 : 0),
  }));
}
