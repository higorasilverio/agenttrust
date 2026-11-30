export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** `totalCents` is a whole number of cents, never negative. */
/** Exact binary scaling: returns [integer n, k] with x = n / 2^k. */
function toScaled(x: number): [bigint, number] {
  let k = 0;
  while (!Number.isInteger(x)) {
    x *= 2; // exact for doubles
    k++;
  }
  return [BigInt(x), k];
}

export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const s of shares) {
    if (!s || typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a finite non-negative number');
    }
  }
  // Exact integer arithmetic so rounding losses compare without float error.
  const scaled = shares.map((s) => toScaled(s.weight));
  const kmax = Math.max(...scaled.map(([, k]) => k));
  const weights = scaled.map(([n, k]) => n << BigInt(kmax - k));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('total weight must be positive');

  const total = BigInt(totalCents);
  const parts = weights.map((w) => (total * w) / sum);
  const rems = weights.map((w) => (total * w) % sum);
  const left = Number(total - parts.reduce((a, b) => a + b, 0n));

  const order = shares
    .map((_, i) => i)
    .sort((a, b) => (rems[a] === rems[b] ? a - b : rems[a] > rems[b] ? -1 : 1));
  for (let j = 0; j < left; j++) parts[order[j]] += 1n;

  return shares.map((s, i) => ({ id: s.id, cents: Number(parts[i]) }));
}
