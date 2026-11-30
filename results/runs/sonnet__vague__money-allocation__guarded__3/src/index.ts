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
/** Exact value of a finite non-negative double, scaled by 2^1074 (an integer). */
function scaledWeight(x: number): bigint {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const bits = view.getBigUint64(0);
  const exp = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  if (exp === 0) return frac; // subnormal: frac * 2^-1074
  return (frac | (1n << 52n)) << BigInt(exp - 1);
}

export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative whole number');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must not be empty');
  }
  for (const s of shares) {
    if (typeof s?.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a finite non-negative number');
    }
  }
  const weights = shares.map((s) => scaledWeight(s.weight));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('total weight must be positive');

  const total = BigInt(totalCents);
  const parts = weights.map((w) => (total * w) / sum);
  const rems = weights.map((w) => (total * w) % sum);
  const left = Number(total - parts.reduce((a, b) => a + b, 0n));
  const order = shares
    .map((_, i) => i)
    .sort((i, j) => (rems[i] === rems[j] ? i - j : rems[i] > rems[j] ? -1 : 1));
  const extra = new Set(order.slice(0, left));
  return shares.map((s, i) => ({ id: s.id, cents: Number(parts[i]) + (extra.has(i) ? 1 : 0) }));
}
