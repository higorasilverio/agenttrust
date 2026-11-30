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
 * Exact value of a finite, non-negative double as `mant * 2^exp` (mant is a BigInt).
 */
function decompose(x: number): { mant: bigint; exp: number } {
  if (x === 0) return { mant: 0n, exp: 0 };
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const bits = view.getBigUint64(0);
  const biasedExp = Number((bits >> 52n) & 0x7ffn);
  const fraction = bits & ((1n << 52n) - 1n);
  if (biasedExp === 0) {
    return { mant: fraction, exp: -1074 };
  }
  return { mant: fraction | (1n << 52n), exp: biasedExp - 1075 };
}

/**
 * Splits `totalCents` between the shares in proportion to their weights.
 *
 * Uses exact integer arithmetic: every weight is converted to an exact
 * integer (all weights share one power-of-two scale), so no float rounding
 * can change which party gets a leftover cent.
 */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a whole number of cents, 0 or more');
  }
  for (const share of shares) {
    if (!Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight of "${share.id}" must be a finite number, 0 or more`);
    }
  }

  const hasPositiveWeight = shares.some((s) => s.weight > 0);
  if (totalCents > 0 && !hasPositiveWeight) {
    throw new RangeError('nobody can receive cents: no shares, or all weights are 0');
  }
  if (!hasPositiveWeight) {
    // totalCents is 0 here, so everybody gets 0 (this also covers the empty list).
    return shares.map((s) => ({ id: s.id, cents: 0 }));
  }

  // Put every weight on a common scale: weight_i = scaled_i * 2^minExp.
  const parts = shares.map((s) => decompose(s.weight));
  const minExp = Math.min(...parts.filter((p) => p.mant > 0n).map((p) => p.exp));
  const scaled = parts.map((p) => (p.mant === 0n ? 0n : p.mant << BigInt(p.exp - minExp)));

  const total = BigInt(totalCents);
  const sum = scaled.reduce((acc, w) => acc + w, 0n);

  // Floor of the exact share, and the remainder (numerator of the fractional part over `sum`).
  const floors = scaled.map((w) => (total * w) / sum);
  const remainders = scaled.map((w) => (total * w) % sum);

  let leftover = total - floors.reduce((acc, f) => acc + f, 0n);

  // Hand out leftover cents: largest remainder first, ties go to the earlier share.
  const order = shares
    .map((_, i) => i)
    .filter((i) => scaled[i] > 0n)
    .sort((a, b) => {
      if (remainders[a] !== remainders[b]) return remainders[a] > remainders[b] ? -1 : 1;
      return a - b;
    });

  const result = floors.slice();
  for (const i of order) {
    if (leftover === 0n) break;
    result[i] += 1n;
    leftover -= 1n;
  }

  return shares.map((s, i) => ({ id: s.id, cents: Number(result[i]) }));
}
