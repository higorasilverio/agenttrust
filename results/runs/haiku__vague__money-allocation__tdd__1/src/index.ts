export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

function validate(totalCents: number, shares: Share[]): void {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (shares.length === 0) {
    throw new RangeError('shares must not be empty');
  }
  for (const s of shares) {
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError(`weight of "${s.id}" must be a finite number >= 0`);
    }
  }
  const weightSum = shares.reduce((sum, s) => sum + s.weight, 0);
  if (!Number.isFinite(weightSum) || weightSum <= 0) {
    throw new RangeError('weights must sum to a finite number greater than 0');
  }
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  validate(totalCents, shares);

  const weightSum = shares.reduce((sum, s) => sum + s.weight, 0);
  const exact = shares.map((s) => (totalCents * s.weight) / weightSum);
  const cents = exact.map((x) => Math.floor(x));
  const remainders = exact.map((x, i) => x - cents[i]);
  let leftover = totalCents - cents.reduce((sum, c) => sum + c, 0);

  // Largest remainder first. The index tie-break keeps earlier parties first on ties.
  const order = shares
    .map((_, i) => i)
    .sort((i, j) => remainders[j] - remainders[i] || i - j);
  for (const i of order) {
    if (leftover === 0) break;
    cents[i] += 1;
    leftover -= 1;
  }

  return shares.map((s, i) => ({ id: s.id, cents: cents[i] }));
}
