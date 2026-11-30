export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact conversion of a finite, non-negative double to an integer scaled by 2^1074. */
function scaleWeight(w: number): bigint {
  if (w === 0) return 0n;
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, w);
  const hi = dv.getUint32(0);
  const lo = dv.getUint32(4);
  const expBits = (hi >>> 20) & 0x7ff;
  let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let exp: number;
  if (expBits === 0) {
    exp = -1074;
  } else {
    mant |= 1n << 52n;
    exp = expBits - 1075;
  }
  return mant << BigInt(exp + 1074);
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  for (const s of shares) {
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a finite, non-negative number');
    }
  }
  if (totalCents === 0) return shares.map((s) => ({ id: s.id, cents: 0 }));

  const weights = shares.map((s) => scaleWeight(s.weight));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) {
    throw new RangeError('no party with positive weight to allocate to');
  }

  const total = BigInt(totalCents);
  const base: bigint[] = [];
  const rem: bigint[] = [];
  let given = 0n;
  for (const w of weights) {
    const num = total * w;
    const q = num / sum;
    base.push(q);
    rem.push(num % sum);
    given += q;
  }
  const left = Number(total - given);
  const order = shares
    .map((_, i) => i)
    .filter((i) => rem[i] > 0n)
    .sort((a, b) => (rem[a] === rem[b] ? a - b : rem[a] > rem[b] ? -1 : 1));
  const extra = new Set(order.slice(0, left));

  return shares.map((s, i) => ({
    id: s.id,
    cents: Number(base[i]) + (extra.has(i) ? 1 : 0),
  }));
}
