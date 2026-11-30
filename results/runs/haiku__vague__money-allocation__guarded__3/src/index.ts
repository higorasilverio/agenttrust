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
 * Converts a finite, non-negative double into an exact integer numerator
 * and a binary exponent: value = numerator / 2^exponent.
 * Doubling a double is exact, so this is lossless.
 */
function toDyadic(value: number): { numerator: bigint; exponent: number } {
  let x = value;
  let exponent = 0;
  while (!Number.isInteger(x)) {
    x *= 2;
    exponent += 1;
  }
  return { numerator: BigInt(x), exponent };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const share of shares) {
    if (!Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight for "${share.id}" must be a finite, non-negative number`);
    }
  }

  // Put every weight over a common power-of-two denominator so the arithmetic is exact.
  const dyadics = shares.map((share) => toDyadic(share.weight));
  const maxExponent = Math.max(...dyadics.map((d) => d.exponent));
  const scaled = dyadics.map((d) => d.numerator << BigInt(maxExponent - d.exponent));
  const weightSum = scaled.reduce((sum, w) => sum + w, 0n);
  if (weightSum === 0n) {
    throw new RangeError('at least one weight must be greater than zero');
  }

  const total = BigInt(totalCents);
  const floors = scaled.map((w) => (total * w) / weightSum);
  const remainders = scaled.map((w) => (total * w) % weightSum);

  // Cents left over after flooring; always fewer than the number of shares.
  let leftover = total - floors.reduce((sum, f) => sum + f, 0n);

  // Hand out leftover cents to the largest remainders; ties go to the earlier share.
  const order = shares.map((_, index) => index);
  order.sort((a, b) => {
    if (remainders[a] !== remainders[b]) return remainders[a] > remainders[b] ? -1 : 1;
    return a - b;
  });

  const cents = floors.slice();
  for (const index of order) {
    if (leftover === 0n) break;
    cents[index] += 1n;
    leftover -= 1n;
  }

  return shares.map((share, index) => ({ id: share.id, cents: Number(cents[index]) }));
}
