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
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must not be empty');
  }
  for (const s of shares) {
    if (typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weights must be finite and non-negative');
    }
  }
  const sum = shares.reduce((a, s) => a + s.weight, 0);
  if (!(sum > 0) || !Number.isFinite(sum)) {
    throw new RangeError('weights must have a positive, finite sum');
  }

  // Exact BigInt arithmetic for integer weights; tolerant floats otherwise.
  if (shares.every((s) => Number.isSafeInteger(s.weight)) && Number.isSafeInteger(sum)) {
    const T = BigInt(totalCents);
    const S = BigInt(sum);
    const prods = shares.map((s) => T * BigInt(s.weight));
    const floors = prods.map((p) => Number(p / S));
    const r = prods.map((p) => p % S);
    return finish(shares, floors, totalCents, (i, j) => (r[i] === r[j] ? 0 : r[i] > r[j] ? -1 : 1));
  }
  const floors = shares.map((s) => Math.floor((totalCents * s.weight) / sum + 1e-9));
  const rems = shares.map((s, i) => (totalCents * s.weight) / sum - floors[i]);
  return finish(shares, floors, totalCents, (i, j) =>
    Math.abs(rems[i] - rems[j]) < 1e-9 ? 0 : rems[j] < rems[i] ? -1 : 1,
  );
}

function finish(
  shares: Share[],
  floors: number[],
  total: number,
  cmp: (i: number, j: number) => number,
): Allocation[] {
  // Float tolerance could over-floor; never exceed the total.
  let over = floors.reduce((a, b) => a + b, 0) - total;
  for (let i = floors.length - 1; over > 0 && i >= 0; i--) {
    const d = Math.min(over, floors[i]);
    floors[i] -= d;
    over -= d;
  }
  let left = total - floors.reduce((a, b) => a + b, 0);
  const order = shares.map((_, i) => i).sort((i, j) => cmp(i, j) || i - j);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) floors[order[k]]++;
  return shares.map((s, i) => ({ id: s.id, cents: floors[i] }));
}
