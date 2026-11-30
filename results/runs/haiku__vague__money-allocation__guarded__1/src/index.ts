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
 * Converts a finite, non-negative number into an exact integer numerator over a
 * power of two. Returns [numerator, exponent] such that value = numerator / 2^exponent.
 */
function toExactDyadic(value: number): [bigint, number] {
  let exponent = 0;
  let scaled = value;
  // Doubles are dyadic rationals, so this loop terminates within ~1074 steps
  // and every multiplication by 2 is exact.
  while (!Number.isInteger(scaled)) {
    scaled *= 2;
    exponent += 1;
  }
  return [BigInt(scaled), exponent];
}

/**
 * Splits `totalCents` between parties by weight. Each party gets its share rounded
 * down; the leftover cents go one each to the parties that lost the most in rounding,
 * ties going to the earlier party. The returned parts always sum to `totalCents`.
 *
 * @throws {RangeError} if `totalCents` is not a non-negative safe integer, if `shares`
 * is empty, or if any weight is not a finite non-negative number or all weights are zero.
 */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must contain at least one party');
  }
  for (const share of shares) {
    if (!Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight for "${share.id}" must be a finite non-negative number`);
    }
  }

  // Put every weight over a common power-of-two denominator so all arithmetic is exact integer arithmetic.
  const dyadics = shares.map((share) => toExactDyadic(share.weight));
  const commonExponent = Math.max(...dyadics.map(([, exponent]) => exponent));
  const weights = dyadics.map(
    ([numerator, exponent]) => numerator << BigInt(commonExponent - exponent),
  );
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0n);
  if (weightSum === 0n) {
    throw new RangeError('at least one weight must be positive');
  }

  const total = BigInt(totalCents);
  const floors = weights.map((weight) => (total * weight) / weightSum);
  const remainders = weights.map((weight) => (total * weight) % weightSum);
  const leftover = total - floors.reduce((sum, floor) => sum + floor, 0n);

  // Largest remainder first; ties go to the earlier party.
  const order = shares
    .map((_, index) => index)
    .sort((a, b) => {
      if (remainders[a] !== remainders[b]) {
        return remainders[a] > remainders[b] ? -1 : 1;
      }
      return a - b;
    });

  const bonus = new Array<bigint>(shares.length).fill(0n);
  for (let i = 0; i < Number(leftover); i++) {
    bonus[order[i]] = 1n;
  }

  return shares.map((share, index) => ({
    id: share.id,
    cents: Number(floors[index] + bonus[index]),
  }));
}
