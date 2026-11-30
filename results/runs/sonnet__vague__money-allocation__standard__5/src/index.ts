export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact value of a finite non-negative double as a BigInt scaled by 2^1074. */
function exactWeight(w: number): bigint {
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, w);
  const hi = dv.getUint32(0);
  const lo = dv.getUint32(4);
  const exp = (hi >>> 20) & 0x7ff;
  const mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  if (exp === 0) return mant; // subnormal: mant * 2^-1074
  return (mant | (1n << 52n)) << BigInt(exp - 1);
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const s of shares) {
    if (!s || typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weights must be finite and non-negative');
    }
  }
  const weights = shares.map((s) => exactWeight(s.weight));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('total weight must be positive');

  const total = BigInt(totalCents);
  const parts = weights.map((w, i) => {
    const num = total * w;
    return { i, base: num / sum, rem: num % sum };
  });
  let left = Number(total - parts.reduce((a, p) => a + p.base, 0n));
  const order = [...parts].sort((a, b) =>
    a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1,
  );
  const extra = new Set<number>();
  for (const p of order) {
    if (left-- <= 0) break;
    extra.add(p.i);
  }
  return shares.map((s, i) => ({
    id: s.id,
    cents: Number(parts[i].base) + (extra.has(i) ? 1 : 0),
  }));
}
