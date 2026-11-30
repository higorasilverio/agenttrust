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
/**
 * Converts non-negative finite weights to exact BigInts that share one scale.
 * Each double is exactly m * 2^-k, so scaling by 2^k makes it an integer.
 */
function exactWeights(weights: number[]): bigint[] {
  const scaled = weights.map((w) => {
    let s = w;
    let k = 0;
    while (!Number.isInteger(s)) {
      s *= 2;
      k++;
    }
    return { s, k };
  });
  const maxK = Math.max(0, ...scaled.map((x) => x.k));
  return scaled.map(({ s, k }) => BigInt(s) << BigInt(maxK - k));
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative whole number');
  }
  if (shares.length === 0) {
    throw new RangeError('shares must not be empty');
  }
  for (const s of shares) {
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weights must be finite and non-negative');
    }
  }
  const weights = exactWeights(shares.map((s) => s.weight));
  const totalWeight = weights.reduce((a, w) => a + w, 0n);
  if (totalWeight === 0n) {
    throw new RangeError('at least one weight must be greater than 0');
  }

  const total = BigInt(totalCents);
  const floors = weights.map((w) => (total * w) / totalWeight);
  const remainders = weights.map((w) => (total * w) % totalWeight);
  let leftover = total - floors.reduce((a, f) => a + f, 0n);

  // Largest remainder first (the party that lost the most to rounding); ties go to the earlier party.
  const order = shares.map((_, i) => i).sort((i, j) => {
    if (remainders[i] !== remainders[j]) return remainders[i] > remainders[j] ? -1 : 1;
    return i - j;
  });
  for (const i of order) {
    if (leftover === 0n) break;
    floors[i] += 1n;
    leftover -= 1n;
  }

  return shares.map((s, i) => ({ id: s.id, cents: Number(floors[i]) }));
}
