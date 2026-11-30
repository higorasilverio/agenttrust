export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/**
 * Converts a finite, non-negative float into an exact scaled BigInt.
 * Returns `[n, k]` such that `n / 2^k === x`, with `n` and `k` chosen so
 * that the result is exact (floats are dyadic rationals).
 */
function toExactDyadic(x: number): [bigint, number] {
  let k = 0;
  let scaled = x;
  while (!Number.isInteger(scaled)) {
    k += 1;
    scaled = x * 2 ** k; // multiplying by a power of two is exact
  }
  return [BigInt(scaled), k];
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  for (const share of shares) {
    if (!Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight for "${share.id}" must be finite and non-negative`);
    }
  }

  if (totalCents === 0) {
    return shares.map((s) => ({ id: s.id, cents: 0 }));
  }

  const totalWeight = shares.reduce((sum, s) => sum + s.weight, 0);
  if (shares.length === 0 || totalWeight === 0) {
    throw new RangeError('no party can receive a positive amount');
  }

  // Use exact arithmetic: scale every weight to a common power-of-two
  // denominator so that all weights become integers (BigInt).
  let maxBits = 0;
  const exact = shares.map((s) => {
    const [n, k] = toExactDyadic(s.weight);
    if (k > maxBits) maxBits = k;
    return [n, k] as const;
  });
  const weights = exact.map(([n, k]) => n << BigInt(maxBits - k));
  const W = weights.reduce((sum, w) => sum + w, 0n);
  const T = BigInt(totalCents);

  // Exact share = T * w / W. Floor it and keep the remainder for ranking.
  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const w of weights) {
    const numerator = T * w;
    floors.push(numerator / W);
    remainders.push(numerator % W);
  }

  let leftover = T - floors.reduce((sum, f) => sum + f, 0n);

  // Largest remainder first; ties go to the earlier party in the list.
  const order = shares
    .map((_, i) => i)
    .sort((a, b) => {
      if (remainders[a] !== remainders[b]) return remainders[a] > remainders[b] ? -1 : 1;
      return a - b;
    });

  const result = floors.slice();
  for (const i of order) {
    if (leftover === 0n) break;
    result[i] += 1n;
    leftover -= 1n;
  }

  return shares.map((s, i) => ({ id: s.id, cents: Number(result[i]) }));
}
