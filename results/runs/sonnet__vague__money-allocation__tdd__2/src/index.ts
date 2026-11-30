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
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must not be empty');
  }
  for (const { weight } of shares) {
    if (!Number.isFinite(weight) || weight < 0) {
      throw new RangeError('weights must be finite and non-negative');
    }
  }
  const sum = shares.reduce((a, s) => a + s.weight, 0);
  if (!Number.isFinite(sum) || sum <= 0) {
    throw new RangeError('weights must have a positive, finite sum');
  }

  // Exact (BigInt) arithmetic for integer weights, floating point otherwise.
  const exact = shares.every((s) => Number.isInteger(s.weight));
  const floors: number[] = [];
  const losses: number[] = [];
  if (exact) {
    const total = BigInt(totalCents);
    const S = shares.reduce((a, s) => a + BigInt(s.weight), 0n);
    for (const s of shares) {
      const num = total * BigInt(s.weight);
      floors.push(Number(num / S));
      losses.push(Number(num % S) / Number(S));
    }
  } else {
    for (const s of shares) {
      const exactShare = (totalCents * s.weight) / sum;
      const f = Math.floor(exactShare);
      floors.push(f);
      losses.push(exactShare - f);
    }
  }

  const floored = floors.reduce((a, b) => a + b, 0);
  let left = Math.min(Math.max(totalCents - floored, 0), shares.length);
  const order = shares
    .map((_, i) => i)
    .filter((i) => shares[i].weight > 0)
    .sort((a, b) => losses[b] - losses[a] || a - b);
  for (const i of order) {
    if (left === 0) break;
    floors[i] += 1;
    left -= 1;
  }
  return shares.map((s, i) => ({ id: s.id, cents: floors[i] }));
}
