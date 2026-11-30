export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact (numerator, power-of-two exponent) form of a finite non-negative double. */
function toScaled(w: number): { n: bigint; k: number } {
  let k = 0;
  while (!Number.isInteger(w)) {
    w *= 2; // exact for doubles
    k++;
  }
  return { n: BigInt(w), k };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (shares.length === 0) throw new RangeError('shares must not be empty');
  for (const { weight } of shares) {
    if (!Number.isFinite(weight) || weight < 0) {
      throw new RangeError('weight must be a finite non-negative number');
    }
  }
  if (shares.every((x) => x.weight === 0)) {
    throw new RangeError('at least one weight must be positive');
  }
  const parts = shares.map((x) => toScaled(x.weight));
  const maxK = parts.reduce((m, p) => Math.max(m, p.k), 0);
  const weights = parts.map((p) => p.n << BigInt(maxK - p.k));
  const totalWeight = weights.reduce((s, w) => s + w, 0n);
  const total = BigInt(totalCents);

  const floors = weights.map((w) => (total * w) / totalWeight);
  const losses = weights.map((w) => (total * w) % totalWeight);
  let left = Number(total - floors.reduce((s, f) => s + f, 0n));

  const order = shares
    .map((_, i) => i)
    .sort((a, b) => (losses[a] === losses[b] ? a - b : losses[a] > losses[b] ? -1 : 1));
  const cents = floors.map(Number);
  for (const i of order) {
    if (left-- <= 0) break;
    cents[i]++;
  }
  return shares.map((x, i) => ({ id: x.id, cents: cents[i] }));
}
