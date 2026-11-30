export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/**
 * Exact value of a finite, non-negative double as `m * 2^e` (m is a BigInt).
 * Using the exact binary value avoids floating-point error in the quotas.
 */
function exactDouble(w: number): { m: bigint; e: number } {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, w);
  const hi = view.getUint32(0);
  const lo = view.getUint32(4);
  const expBits = (hi >>> 20) & 0x7ff;
  const fraction = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  if (expBits === 0) return { m: fraction, e: -1074 }; // zero or subnormal
  return { m: fraction | (1n << 52n), e: expBits - 1075 };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative whole number');
  }
  if (shares.length === 0) {
    throw new RangeError('at least one share is required');
  }
  for (const s of shares) {
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError(`weight of "${s.id}" must be a finite non-negative number`);
    }
  }

  // Put every weight over one common power-of-two denominator so they are integers.
  const parts = shares.map((s) => exactDouble(s.weight));
  const shift = Math.max(0, ...parts.map((p) => -p.e));
  const weights = parts.map((p) => p.m << BigInt(shift + p.e));
  const sum = weights.reduce((acc, w) => acc + w, 0n);
  if (sum === 0n) {
    throw new RangeError('at least one weight must be positive');
  }

  // Each party's exact quota is total * weight / sum: floor it, keep the remainder.
  const total = BigInt(totalCents);
  const cents = weights.map((w) => (total * w) / sum);
  const remainders = weights.map((w) => (total * w) % sum);
  let leftover = total - cents.reduce((acc, c) => acc + c, 0n);

  // Leftover cents go one each to the largest remainders; ties go to the earlier party.
  const order = shares.map((_, i) => i).sort((i, j) => {
    if (remainders[i] !== remainders[j]) return remainders[i] > remainders[j] ? -1 : 1;
    return i - j;
  });
  for (const i of order) {
    if (leftover === 0n) break;
    cents[i] += 1n;
    leftover -= 1n;
  }

  return shares.map((s, i) => ({ id: s.id, cents: Number(cents[i]) }));
}
