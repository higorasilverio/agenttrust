export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Scale a finite, non-negative double to an exact integer using a shared power-of-two scale. */
function toExactNumerators(weights: number[]): bigint[] {
  // Find, for each weight, the smallest k such that weight * 2^k is an integer.
  // Doubling is exact for finite doubles, so this terminates within ~1074 steps.
  const exps = weights.map((w) => {
    let x = w;
    let k = 0;
    while (!Number.isInteger(x)) {
      x *= 2;
      k++;
    }
    return { mantissa: BigInt(x), k };
  });
  const maxK = exps.reduce((m, e) => Math.max(m, e.k), 0);
  // Every weight is now exactly mantissa / 2^maxK (common denominator cancels out later).
  return exps.map((e) => e.mantissa << BigInt(maxK - e.k));
}

/**
 * Splits `totalCents` between the parties by weight, rounding every part down,
 * then hands out the leftover cents one each to the parties that lost the most
 * in rounding (ties go to the earlier party). The parts always sum to `totalCents`.
 * Arithmetic is exact (BigInt), so no floating-point error can lose or create a cent.
 *
 * @throws {RangeError} if `totalCents` is not a non-negative safe integer, `shares`
 *   is empty, or any weight is not a finite non-negative number, or all weights are zero.
 */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError(`totalCents must be a non-negative safe integer, got ${totalCents}`);
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must contain at least one party');
  }
  for (const share of shares) {
    if (!Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight must be a finite non-negative number, got ${share.weight} for "${share.id}"`);
    }
  }

  const numerators = toExactNumerators(shares.map((s) => s.weight));
  const denominator = numerators.reduce((a, b) => a + b, 0n);
  if (denominator === 0n) {
    throw new RangeError('at least one weight must be greater than zero');
  }

  const total = BigInt(totalCents);
  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const n of numerators) {
    const exact = total * n; // share = exact / denominator
    floors.push(exact / denominator);
    remainders.push(exact % denominator); // comparable directly: same denominator for all
  }

  const floorSum = floors.reduce((a, b) => a + b, 0n);
  let leftover = total - floorSum; // always 0 <= leftover < shares.length

  const order = shares.map((_, i) => i).sort((a, b) => {
    if (remainders[a] !== remainders[b]) return remainders[a] > remainders[b] ? -1 : 1;
    return a - b;
  });

  const cents = floors.slice();
  for (const i of order) {
    if (leftover === 0n) break;
    cents[i] += 1n;
    leftover -= 1n;
  }

  return shares.map((s, i) => ({ id: s.id, cents: Number(cents[i]) }));
}
