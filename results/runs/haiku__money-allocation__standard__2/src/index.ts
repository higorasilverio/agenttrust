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
 * Converts a finite, non-negative double into an exact integer numerator over a
 * power-of-two denominator. Every finite double is a dyadic rational, so this is lossless.
 */
function toDyadic(x: number): { num: bigint; den: bigint } {
  let v = x;
  let den = 1n;
  while (!Number.isInteger(v)) {
    v *= 2; // exact in binary floating point
    den *= 2n;
  }
  return { num: BigInt(v), den };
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

  const total = BigInt(totalCents);

  if (total === 0n) {
    return shares.map((s) => ({ id: s.id, cents: 0 }));
  }

  // Put every weight over one common power-of-two denominator so they become exact integers.
  const dyadics = shares.map((s) => toDyadic(s.weight));
  let commonDen = 1n;
  for (const d of dyadics) {
    if (d.den > commonDen) commonDen = d.den;
  }
  const weights = dyadics.map((d) => d.num * (commonDen / d.den));
  const weightSum = weights.reduce((a, b) => a + b, 0n);

  if (weightSum === 0n) {
    throw new RangeError('cannot allocate a positive amount when there is no party with weight above 0');
  }

  // Exact share = total * w / weightSum. Floor it, and keep the remainder for ranking.
  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const w of weights) {
    const numerator = total * w;
    floors.push(numerator / weightSum);
    remainders.push(numerator % weightSum);
  }

  let leftover = total - floors.reduce((a, b) => a + b, 0n);

  // Largest fractional part first; ties go to the earlier party in the list.
  const order = shares
    .map((_, i) => i)
    .filter((i) => weights[i] > 0n)
    .sort((a, b) => {
      if (remainders[a] !== remainders[b]) return remainders[a] > remainders[b] ? -1 : 1;
      return a - b;
    });

  for (const i of order) {
    if (leftover === 0n) break;
    floors[i] += 1n;
    leftover -= 1n;
  }

  return shares.map((s, i) => ({ id: s.id, cents: Number(floors[i]) }));
}
