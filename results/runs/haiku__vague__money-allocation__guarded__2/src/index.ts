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
 * Converts a finite, non-negative double into an exact integer numerator over
 * a power of two: value = numerator / 2^exponent. Doubles are dyadic rationals,
 * so this is exact.
 */
function toDyadic(value: number): { numerator: bigint; exponent: number } {
  let x = value;
  let exponent = 0;
  while (!Number.isInteger(x)) {
    x *= 2; // exact for doubles
    exponent++;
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

  // Put every weight on a common integer scale so the arithmetic is exact.
  const dyadics = shares.map((s) => toDyadic(s.weight));
  const maxExponent = dyadics.reduce((m, d) => Math.max(m, d.exponent), 0);
  const weights = dyadics.map((d) => d.numerator << BigInt(maxExponent - d.exponent));
  const weightSum = weights.reduce((a, b) => a + b, 0n);
  if (weightSum === 0n) {
    throw new RangeError('at least one weight must be greater than zero');
  }

  const total = BigInt(totalCents);
  const parts = weights.map((w, index) => {
    const product = total * w;
    return {
      index,
      floor: product / weightSum,
      remainder: product % weightSum, // the lost fraction, scaled by weightSum
    };
  });

  const floorSum = parts.reduce((a, p) => a + p.floor, 0n);
  let leftover = total - floorSum; // always less than the number of parties

  // Largest lost fraction first; on a tie, the earlier party first.
  const byLoss = [...parts].sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1;
    return a.index - b.index;
  });
  const extra = new Array<bigint>(shares.length).fill(0n);
  for (const p of byLoss) {
    if (leftover === 0n) break;
    extra[p.index] = 1n;
    leftover -= 1n;
  }

  return shares.map((share, index) => ({
    id: share.id,
    cents: Number(parts[index].floor + extra[index]),
  }));
}
