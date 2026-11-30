export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact decomposition of a finite non-negative double: weight = m * 2^e. */
function decompose(w: number): { m: bigint; e: number } {
  if (w === 0) return { m: 0n, e: 0 };
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, w);
  const hi = view.getUint32(0);
  const lo = view.getUint32(4);
  const expBits = (hi >>> 20) & 0x7ff;
  const frac = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  return expBits === 0
    ? { m: frac, e: -1074 }
    : { m: frac | (1n << 52n), e: expBits - 1075 };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  const parts: { m: bigint; e: number }[] = [];
  for (const s of shares) {
    if (!s || typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weights must be finite and non-negative');
    }
    parts.push(decompose(s.weight));
  }
  const nonZero = parts.filter((p) => p.m > 0n);
  if (nonZero.length === 0) {
    throw new RangeError('total weight must be positive');
  }

  // Exact integer arithmetic: scale every weight to a common exponent.
  const minE = Math.min(...nonZero.map((p) => p.e));
  const weights = parts.map((p) => (p.m === 0n ? 0n : p.m << BigInt(p.e - minE)));
  const sum = weights.reduce((a, b) => a + b, 0n);
  const total = BigInt(totalCents);

  const rows = weights.map((w, index) => ({
    index,
    w,
    cents: (total * w) / sum,
    rest: (total * w) % sum,
  }));

  const left = Number(total - rows.reduce((a, r) => a + r.cents, 0n));
  const order = rows
    .filter((r) => r.w > 0n)
    .sort((a, b) => (a.rest === b.rest ? a.index - b.index : a.rest > b.rest ? -1 : 1));
  for (let i = 0; i < left; i++) order[i].cents += 1n;

  return rows.map((r) => ({ id: shares[r.index].id, cents: Number(r.cents) }));
}
