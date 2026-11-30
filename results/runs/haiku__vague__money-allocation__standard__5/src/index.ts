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
 * Splits `totalCents` between the shares in proportion to their weights.
 *
 * Each party gets its share rounded down. The leftover cents are handed out one
 * each to the parties that lost the most in rounding (largest remainder); ties go
 * to the party earlier in the list. The parts always sum to `totalCents` exactly.
 *
 * All arithmetic is exact (BigInt), so floating-point error cannot change the result.
 *
 * `totalCents` is a whole number of cents, never negative.
 */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const share of shares) {
    if (typeof share.weight !== 'number' || !Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight of "${share.id}" must be a finite number >= 0`);
    }
  }

  const weights = toExactIntegers(shares.map((s) => s.weight));
  const totalWeight = weights.reduce((a, b) => a + b, 0n);
  if (totalWeight === 0n) {
    throw new RangeError('at least one weight must be greater than 0');
  }

  const total = BigInt(totalCents);
  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const w of weights) {
    const numerator = total * w;
    floors.push(numerator / totalWeight);
    remainders.push(numerator % totalWeight);
  }

  const assigned = floors.reduce((a, b) => a + b, 0n);
  let leftover = total - assigned; // always an integer in [0, shares.length)

  // Indices sorted by remainder descending; ties keep list order (stable sort).
  const order = shares.map((_, i) => i);
  order.sort((a, b) => (remainders[a] === remainders[b] ? 0 : remainders[a] > remainders[b] ? -1 : 1));

  for (const i of order) {
    if (leftover === 0n) break;
    if (remainders[i] === 0n) break; // no more parties lost anything to rounding
    floors[i] += 1n;
    leftover -= 1n;
  }

  return shares.map((s, i) => ({ id: s.id, cents: Number(floors[i]) }));
}

/**
 * Converts non-negative finite doubles into BigInts that share one common scale,
 * so that their ratios are exact. Each double is a dyadic rational m * 2^-k, so
 * scaling every value by 2^K (K = the largest k needed) makes all of them integers.
 */
function toExactIntegers(values: number[]): bigint[] {
  let maxExp = 0;
  const decomposed = values.map((v) => {
    let exp = 0;
    let x = v;
    while (!Number.isInteger(x)) {
      x *= 2;
      exp++;
    }
    if (exp > maxExp) maxExp = exp;
    return { x, exp };
  });
  return decomposed.map(({ x, exp }) => BigInt(x) << BigInt(maxExp - exp));
}
