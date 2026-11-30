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
 * to the earlier party in the list. The parts always sum to `totalCents`.
 *
 * Arithmetic is exact: each weight is converted to an exact integer (a finite
 * double is a dyadic rational), so no floating-point error affects the result.
 *
 * @throws {RangeError} on invalid input.
 */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const share of shares) {
    if (typeof share !== 'object' || share === null) {
      throw new RangeError('each share must be an object');
    }
    if (!Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight for "${share.id}" must be a finite non-negative number`);
    }
  }

  // Make every weight an exact integer by scaling with powers of two.
  // Find, for each weight, how many doublings make it an integer, then align to the max.
  const doublings = shares.map((share) => {
    let x = share.weight;
    let k = 0;
    while (!Number.isInteger(x)) {
      x *= 2; // exact in binary floating point
      k++;
    }
    return { x, k };
  });
  const maxK = Math.max(...doublings.map((d) => d.k));
  const weights = doublings.map(({ x, k }) => BigInt(x) << BigInt(maxK - k));

  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) {
    throw new RangeError('at least one weight must be positive');
  }

  const total = BigInt(totalCents);
  const parts = weights.map((w) => {
    const product = total * w;
    return { floor: product / sum, remainder: product % sum };
  });

  let leftover = total - parts.reduce((a, p) => a + p.floor, 0n);

  // Largest remainder first; ties resolved by original position (stable sort).
  const order = parts
    .map((p, index) => ({ index, remainder: p.remainder }))
    .sort((a, b) => (a.remainder > b.remainder ? -1 : a.remainder < b.remainder ? 1 : a.index - b.index));

  const cents = parts.map((p) => p.floor);
  for (const { index } of order) {
    if (leftover === 0n) break;
    cents[index] += 1n;
    leftover -= 1n;
  }

  return shares.map((share, i) => ({ id: share.id, cents: Number(cents[i]) }));
}
