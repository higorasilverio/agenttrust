export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact decomposition of a finite non-negative double: x = m * 2^e. */
function decompose(x: number): [bigint, number] {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const bits = view.getBigUint64(0);
  const expBits = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  if (expBits === 0) return [frac, -1074];
  return [frac | (1n << 52n), expBits - 1075];
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const s of shares) {
    if (typeof s?.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a finite non-negative number');
    }
  }
  // Exact arithmetic: express every weight as an integer over a common power of two.
  const parts = shares.map((s) => decompose(s.weight));
  const minExp = parts.reduce((m, [, e]) => Math.min(m, e), Infinity);
  const weights = parts.map(([m, e]) => m << BigInt(e - minExp));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('at least one weight must be positive');

  const total = BigInt(totalCents);
  const result = shares.map((s, i) => ({
    id: s.id,
    cents: Number((total * weights[i]) / sum),
    rem: (total * weights[i]) % sum,
    i,
  }));
  let left = totalCents - result.reduce((a, r) => a + r.cents, 0);
  const order = [...result].sort((a, b) =>
    a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1,
  );
  for (const r of order) {
    if (left <= 0) break;
    r.cents += 1;
    left--;
  }
  return result.map((r) => ({ id: r.id, cents: r.cents }));
}
