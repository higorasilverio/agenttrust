export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (shares.length === 0) {
    throw new RangeError('at least one share is required');
  }
  for (const s of shares) {
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError(`weight for "${s.id}" must be a finite number >= 0`);
    }
  }
  const weights = exactWeights(shares);
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) {
    throw new RangeError('at least one weight must be greater than zero');
  }
  const total = BigInt(totalCents);
  const products = weights.map((w) => total * w);
  const cents = products.map((p) => p / sum);
  const remainders = products.map((p) => p % sum);
  let leftover = total - cents.reduce((a, b) => a + b, 0n);
  // Largest rounding loss first; on a tie, the earlier party first.
  const order = shares.map((_, i) => i).sort((i, j) => {
    if (remainders[i] !== remainders[j]) return remainders[i] > remainders[j] ? -1 : 1;
    return i - j;
  });
  for (const i of order) {
    if (leftover === 0n) break;
    cents[i] += 1n;
    leftover -= 1n;
  }
  return shares.map((s, i) => ({ id: s.id, cents: Number(cents[i]) }));
}

/**
 * Reads each weight as the decimal it was written as (0.07 means 7/100, not the
 * nearest binary double) and returns integers over one shared decimal denominator.
 */
function exactWeights(shares: Share[]): bigint[] {
  const parts = shares.map((s) => {
    const [mantissa, exponentText] = String(s.weight).split('e');
    const [whole, fraction = ''] = mantissa.split('.');
    const digits = BigInt(whole + fraction);
    const scale = fraction.length - Number(exponentText ?? 0);
    return { digits, scale };
  });
  const maxScale = Math.max(0, ...parts.map((p) => p.scale));
  return parts.map(({ digits, scale }) => digits * 10n ** BigInt(maxScale - scale));
}
