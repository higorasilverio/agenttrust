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
 * Converts non-negative finite doubles to exact BigInt weights that share a
 * common scale. Every double is a dyadic rational, so scaling by powers of two
 * is exact and avoids any floating-point rounding in the split.
 */
function toExactIntegers(weights: number[]): bigint[] {
  const exps = weights.map((w) => {
    let scaled = w;
    let k = 0;
    while (!Number.isInteger(scaled)) {
      scaled *= 2; // exact in floating point
      k++;
    }
    return { scaled, k };
  });
  const maxK = exps.reduce((m, e) => Math.max(m, e.k), 0);
  return exps.map(({ scaled, k }) => BigInt(scaled) * (BigInt(2) ** BigInt(maxK - k)));
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError(`totalCents must be a non-negative safe integer, got ${totalCents}`);
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must contain at least one party');
  }
  for (const s of shares) {
    if (typeof s !== 'object' || s === null) {
      throw new RangeError('each share must be an object');
    }
    if (typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError(`weight must be a finite non-negative number, got ${s.weight}`);
    }
  }

  const weights = toExactIntegers(shares.map((s) => s.weight));
  const totalWeight = weights.reduce((a, b) => a + b, BigInt(0));
  if (totalWeight === BigInt(0)) {
    throw new RangeError('at least one weight must be greater than zero');
  }

  const total = BigInt(totalCents);
  const base: bigint[] = [];
  const remainders: bigint[] = [];
  for (const w of weights) {
    const exact = total * w;
    base.push(exact / totalWeight); // floor
    remainders.push(exact % totalWeight);
  }

  // Cents still to hand out: total - sum(floors). Always less than the party count.
  let leftover = total - base.reduce((a, b) => a + b, BigInt(0));

  // Parties that lost the most in rounding first; ties go to the earlier party.
  const order = shares
    .map((_, i) => i)
    .sort((a, b) => (remainders[a] > remainders[b] ? -1 : remainders[a] < remainders[b] ? 1 : a - b));

  for (const i of order) {
    if (leftover === BigInt(0)) break;
    base[i] += BigInt(1);
    leftover -= BigInt(1);
  }

  return shares.map((s, i) => ({ id: s.id, cents: Number(base[i]) }));
}
