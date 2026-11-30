// Plausible but wrong: every share is rounded to the nearest cent,
// and the last party absorbs the difference. The total is right, the split is not fair.
export type Share = {
  id: string;
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (totalCents < 0) throw new RangeError('totalCents must not be negative');
  const weightSum = shares.reduce((sum, share) => sum + share.weight, 0);
  const result = shares.map((share) => ({ id: share.id, cents: weightSum === 0 ? 0 : Math.round((totalCents * share.weight) / weightSum) }));
  const given = result.reduce((sum, part) => sum + part.cents, 0);
  if (result.length > 0) result[result.length - 1]!.cents += totalCents - given;
  return result;
}
