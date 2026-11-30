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
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) throw new RangeError('totalCents must be an integer, 0 or more');
  for (const share of shares) {
    if (!Number.isFinite(share.weight) || share.weight < 0) throw new RangeError('weight must be a finite number, 0 or more');
  }
  const weightSum = shares.reduce((sum, share) => sum + share.weight, 0);
  if (totalCents > 0 && !(weightSum > 0)) throw new RangeError('there is nobody to give the money to');
  if (totalCents === 0) return shares.map((share) => ({ id: share.id, cents: 0 }));

  // Whole-number math, so a tie is a real tie and not floating point noise.
  const weights = toIntegers(shares.map((share) => share.weight));
  const total = BigInt(totalCents);
  const sum = weights.reduce((acc, weight) => acc + weight, 0n);
  const cents = weights.map((weight) => Number((total * weight) / sum));
  const remainders = weights.map((weight) => (total * weight) % sum);
  let left = totalCents - cents.reduce((acc, value) => acc + value, 0);

  // Largest remainder first. The sort is stable, so ties keep the list order.
  const order = remainders
    .map((remainder, index) => index)
    .filter((index) => remainders[index]! > 0n)
    .sort((a, b) => (remainders[b]! > remainders[a]! ? 1 : remainders[b]! < remainders[a]! ? -1 : 0));
  for (const index of order) {
    if (left === 0) break;
    cents[index]!++;
    left--;
  }

  return shares.map((share, index) => ({ id: share.id, cents: cents[index]! }));
}

/** Scales decimal weights (0.25, 12.5, ...) to whole numbers with the same proportions. */
function toIntegers(weights: number[]): bigint[] {
  let scale = 1;
  const isWhole = (value: number) => Math.abs(value - Math.round(value)) <= 1e-9 * Math.max(1, Math.abs(value));
  while (scale < 1e9 && !weights.every((weight) => isWhole(weight * scale))) scale *= 10;
  return weights.map((weight) => BigInt(Math.round(weight * scale)));
}
