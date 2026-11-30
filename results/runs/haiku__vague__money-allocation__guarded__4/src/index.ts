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
 * Splits `totalCents` between the parties in `shares` by weight.
 *
 * Each party gets its exact share rounded down. The leftover cents go, one each,
 * to the parties that lost the most in rounding (largest remainder); ties go to
 * the earlier party in the list. The result sums to exactly `totalCents`.
 *
 * Arithmetic is exact: each weight is converted to an exact integer multiple of a
 * common power-of-two unit, so no floating-point error can lose or create a cent.
 *
 * Throws `RangeError` when `totalCents` is not a non-negative safe integer, when
 * `shares` is empty, when a weight is not a finite non-negative number, or when all
 * weights are zero.
 */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (typeof totalCents !== 'number' || !Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const share of shares) {
    if (typeof share?.weight !== 'number' || !Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight of "${String(share?.id)}" must be a finite non-negative number`);
    }
  }
  if (shares.every((share) => share.weight === 0)) {
    throw new RangeError('at least one weight must be greater than zero');
  }

  // Scale every weight to an integer: w = x * 2^-s where x is an integer.
  // Doubling is exact, so this loop never loses precision.
  const scaled = shares.map((share) => {
    let x = share.weight;
    let s = 0;
    while (!Number.isInteger(x)) {
      x *= 2;
      s++;
    }
    return { x: BigInt(x), s };
  });
  const maxShift = Math.max(...scaled.map((v) => v.s));
  const units = scaled.map((v) => v.x << BigInt(maxShift - v.s));

  const total = BigInt(totalCents);
  const sumUnits = units.reduce((a, b) => a + b, 0n);

  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const unit of units) {
    const numerator = total * unit;
    floors.push(numerator / sumUnits);
    remainders.push(numerator % sumUnits);
  }

  let leftover = total - floors.reduce((a, b) => a + b, 0n);
  const order = shares.map((_, i) => i).sort((i, j) => {
    if (remainders[i] !== remainders[j]) return remainders[i] > remainders[j] ? -1 : 1;
    return i - j;
  });
  for (const i of order) {
    if (leftover === 0n) break;
    floors[i] += 1n;
    leftover -= 1n;
  }

  return shares.map((share, i) => ({ id: share.id, cents: Number(floors[i]) }));
}
