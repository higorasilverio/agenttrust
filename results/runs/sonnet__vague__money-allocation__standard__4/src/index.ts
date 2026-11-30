export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Decompose a finite non-negative double exactly: value = mantissa * 2^exp. */
function decompose(x: number): [bigint, number] {
  if (x === 0) return [0n, 0];
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const bits = view.getBigUint64(0);
  const e = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  return e === 0 ? [frac, -1074] : [frac | (1n << 52n), e - 1075];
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

  // Convert weights to exact integers (BigInt) so rounding and ties are exact.
  const parts = shares.map((s) => decompose(s.weight));
  const positive = parts.filter(([m]) => m !== 0n);
  if (positive.length === 0) throw new RangeError('at least one weight must be positive');
  const minExp = Math.min(...positive.map(([, e]) => e));
  const weights = parts.map(([m, e]) => (m === 0n ? 0n : m << BigInt(e - minExp)));
  const sum = weights.reduce((a, b) => a + b, 0n);
  const total = BigInt(totalCents);

  const base = weights.map((w) => (total * w) / sum);
  const rem = weights.map((w, i) => total * w - base[i] * sum);
  const left = Number(total - base.reduce((a, b) => a + b, 0n));
  const order = shares
    .map((_, i) => i)
    .sort((a, b) => (rem[a] === rem[b] ? a - b : rem[a] > rem[b] ? -1 : 1));
  for (let k = 0; k < left; k++) base[order[k]] += 1n;

  return shares.map((s, i) => ({ id: s.id, cents: Number(base[i]) }));
}
