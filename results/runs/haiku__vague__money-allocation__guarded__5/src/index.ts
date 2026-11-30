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
 * Exact rational value of a finite, non-negative double, as n / d with d a power of two.
 * Doubles are dyadic rationals, so this is lossless.
 */
function toRational(w: number): { n: bigint; d: bigint } {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, w);
  const bits = view.getBigUint64(0);
  const exp = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  let mant: bigint;
  let e: number;
  if (exp === 0) {
    mant = frac;
    e = -1074;
  } else {
    mant = frac | (1n << 52n);
    e = exp - 1075;
  }
  if (e >= 0) return { n: mant << BigInt(e), d: 1n };
  return { n: mant, d: 1n << BigInt(-e) };
}

/**
 * Splits `totalCents` between the parties by weight, using the largest-remainder method.
 * Each party gets its share rounded down; leftover cents go one each to the parties with the
 * largest rounding loss, ties going to the earlier party. The parts always sum to `totalCents`.
 * Results are returned in the same order as `shares`.
 *
 * @throws {RangeError} if `totalCents` is not a non-negative safe integer, `shares` is empty,
 *   a weight is not a finite non-negative number, or all weights are zero.
 */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const share of shares) {
    if (typeof share.weight !== 'number' || !Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight of "${String(share.id)}" must be a finite non-negative number`);
    }
  }

  // Convert all weights to integers over a common power-of-two denominator, so arithmetic is exact.
  const rationals = shares.map((s) => toRational(s.weight));
  const denom = rationals.reduce((max, r) => (r.d > max ? r.d : max), 1n);
  const weights = rationals.map((r) => r.n * (denom / r.d));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0n);
  if (totalWeight === 0n) {
    throw new RangeError('at least one weight must be greater than zero');
  }

  const total = BigInt(totalCents);
  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const w of weights) {
    const scaled = total * w;
    floors.push(scaled / totalWeight);
    remainders.push(scaled % totalWeight);
  }

  let leftover = total - floors.reduce((sum, f) => sum + f, 0n);
  const order = shares.map((_, i) => i).sort((a, b) => {
    if (remainders[a] !== remainders[b]) return remainders[a] > remainders[b] ? -1 : 1;
    return a - b;
  });
  for (const i of order) {
    if (leftover === 0n) break;
    floors[i] += 1n;
    leftover -= 1n;
  }

  return shares.map((s, i) => ({ id: s.id, cents: Number(floors[i]) }));
}
