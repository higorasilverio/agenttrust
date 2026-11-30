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
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a finite non-negative number');
    }
  }

  const parts = shares.map((s) => decompose(s.weight));
  const minExp = Math.min(...parts.filter((p) => p.mant > 0n).map((p) => p.exp), 0);
  const weights = parts.map((p) => (p.mant === 0n ? 0n : p.mant << BigInt(p.exp - minExp)));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('at least one weight must be positive');

  const total = BigInt(totalCents);
  const base = weights.map((w) => (total * w) / sum);
  const rem = weights.map((w) => (total * w) % sum);
  let left = Number(total - base.reduce((a, b) => a + b, 0n));

  const order = shares
    .map((_, i) => i)
    .sort((a, b) => (rem[a] === rem[b] ? a - b : rem[a] > rem[b] ? -1 : 1));
  const result = base.map(Number);
  for (const i of order) {
    if (left-- <= 0) break;
    result[i] += 1;
  }
  return shares.map((s, i) => ({ id: s.id, cents: result[i] }));
}

/** Exact decomposition of a finite non-negative double into mant * 2^exp. */
function decompose(x: number): { mant: bigint; exp: number } {
  if (x === 0) return { mant: 0n, exp: 0 };
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const hi = view.getUint32(0);
  const lo = view.getUint32(4);
  const e = (hi >>> 20) & 0x7ff;
  const frac = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  return e === 0 ? { mant: frac, exp: -1074 } : { mant: frac | (1n << 52n), exp: e - 1075 };
}
