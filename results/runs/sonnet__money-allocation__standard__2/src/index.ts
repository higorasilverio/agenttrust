export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact value of a non-negative finite double, scaled by 2^1074, as a BigInt. */
function scaled(x: number): bigint {
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, x);
  const hi = dv.getUint32(0);
  const lo = dv.getUint32(4);
  const exp = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  if (exp !== 0) m |= 1n << 52n;
  return m << BigInt(Math.max(exp, 1) - 1);
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  for (const s of shares) {
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a finite non-negative number');
    }
  }
  const weights = shares.map((s) => scaled(s.weight === 0 ? 0 : s.weight));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (totalCents === 0) return shares.map((s) => ({ id: s.id, cents: 0 }));
  if (sum === 0n) throw new RangeError('nobody to allocate to');

  const total = BigInt(totalCents);
  const floors: bigint[] = [];
  const rems: bigint[] = [];
  let given = 0n;
  for (const w of weights) {
    const p = total * w;
    const f = p / sum;
    floors.push(f);
    rems.push(p % sum);
    given += f;
  }
  const order = shares.map((_, i) => i);
  order.sort((a, b) => (rems[a] === rems[b] ? a - b : rems[a] > rems[b] ? -1 : 1));
  const left = Number(total - given);
  for (let k = 0; k < left; k++) floors[order[k]] += 1n;
  return shares.map((s, i) => ({ id: s.id, cents: Number(floors[i]) }));
}
