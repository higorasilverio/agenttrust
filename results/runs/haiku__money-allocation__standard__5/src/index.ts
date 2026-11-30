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
 * Turn a finite, non-negative double into an exact integer numerator over 2^K.
 * Doubling is exact in binary floating point, so this loses nothing.
 * Returns the number of doublings `k` so the caller can scale to a common K.
 */
function toBinaryFraction(weight: number): { mantissa: number; k: number } {
  let x = weight;
  let k = 0;
  while (!Number.isInteger(x)) {
    x *= 2;
    k++;
  }
  return { mantissa: x, k };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a whole number of cents, 0 or more');
  }
  for (const share of shares) {
    if (!Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight for "${share.id}" must be a finite number, 0 or more`);
    }
  }

  const positiveCount = shares.filter((s) => s.weight > 0).length;
  if (totalCents > 0 && positiveCount === 0) {
    throw new RangeError('nobody to give the cents to: list is empty or all weights are 0');
  }

  if (shares.length === 0) {
    return [];
  }
  if (totalCents === 0 || positiveCount === 0) {
    return shares.map((s) => ({ id: s.id, cents: 0 }));
  }

  // Scale every weight to a common binary denominator so they become exact BigInts.
  const fractions = shares.map((s) => toBinaryFraction(s.weight));
  const maxK = Math.max(...fractions.map((f) => f.k));
  const scaled = fractions.map((f) => BigInt(f.mantissa) << BigInt(maxK - f.k));
  const sumWeights = scaled.reduce((acc, w) => acc + w, 0n);
  const total = BigInt(totalCents);

  // Exact share = total * w / sum. Split into floor and remainder (remainder / sum is the fraction).
  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const w of scaled) {
    const numerator = total * w;
    floors.push(numerator / sumWeights);
    remainders.push(numerator % sumWeights);
  }

  let leftover = total - floors.reduce((acc, f) => acc + f, 0n);

  // Largest remainder first; ties go to the earlier party (stable sort on original index).
  const order = shares
    .map((_, i) => i)
    .sort((a, b) => {
      if (remainders[a] !== remainders[b]) {
        return remainders[a] > remainders[b] ? -1 : 1;
      }
      return a - b;
    });

  const extra = new Array<bigint>(shares.length).fill(0n);
  for (const i of order) {
    if (leftover === 0n) break;
    if (scaled[i] === 0n) continue; // weight 0 always gets 0
    extra[i] = 1n;
    leftover -= 1n;
  }

  return shares.map((s, i) => ({
    id: s.id,
    cents: Number(floors[i] + extra[i]),
  }));
}
