export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact decomposition of a finite non-negative double into m * 2^e. */
function decompose(x: number): { m: bigint; e: number } {
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, x);
  const bits = dv.getBigUint64(0);
  const expBits = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & 0xfffffffffffffn;
  if (expBits === 0) return { m: frac, e: -1074 };
  return { m: frac | (1n << 52n), e: expBits - 1075 };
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
    if (!s || typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a finite non-negative number');
    }
  }
  const parts = shares.map((s) => decompose(s.weight));
  const emin = Math.min(...parts.map((p) => (p.m === 0n ? Infinity : p.e)));
  if (!Number.isFinite(emin)) throw new RangeError('total weight must be positive');

  // Exact integer weights on a common scale, so no floating point error.
  const w = parts.map((p) => (p.m === 0n ? 0n : p.m << BigInt(p.e - emin)));
  const sum = w.reduce((a, b) => a + b, 0n);
  const total = BigInt(totalCents);

  const base = w.map((x) => (total * x) / sum);
  const rem = w.map((x) => (total * x) % sum);
  const left = Number(total - base.reduce((a, b) => a + b, 0n));

  // Biggest rounding loss first; ties go to the earlier party.
  const order = shares
    .map((_, i) => i)
    .sort((a, b) => (rem[a] === rem[b] ? a - b : rem[a] > rem[b] ? -1 : 1));
  const cents = base.map(Number);
  for (let k = 0; k < left; k++) cents[order[k]] += 1;

  return shares.map((s, i) => ({ id: s.id, cents: cents[i] }));
}
