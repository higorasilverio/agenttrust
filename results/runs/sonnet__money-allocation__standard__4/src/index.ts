export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Converts a finite non-negative double to an exact [integer, shift] pair: w = int / 2^shift. */
function decompose(w: number): [bigint, number] {
  let shift = 0;
  while (!Number.isInteger(w)) {
    w *= 2; // exact for doubles
    shift++;
  }
  return [BigInt(w), shift];
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  for (const s of shares) {
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a non-negative finite number');
    }
  }
  if (totalCents === 0) return shares.map((s) => ({ id: s.id, cents: 0 }));

  const parts = shares.map((s) => decompose(s.weight));
  const maxShift = parts.reduce((m, [, k]) => Math.max(m, k), 0);
  const weights = parts.map(([n, k]) => n << BigInt(maxShift - k));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('no party with positive weight');

  const total = BigInt(totalCents);
  const floors = weights.map((w) => (total * w) / sum);
  const rems = weights.map((w) => (total * w) % sum);
  const left = Number(total - floors.reduce((a, b) => a + b, 0n));

  const order = rems
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  const extra = new Array<number>(shares.length).fill(0);
  for (let k = 0; k < left; k++) extra[order[k].i] = 1;

  return shares.map((s, i) => ({ id: s.id, cents: Number(floors[i]) + extra[i] }));
}
