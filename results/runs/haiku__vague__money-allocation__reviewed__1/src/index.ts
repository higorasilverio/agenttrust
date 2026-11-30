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
 * Exact decomposition of a finite, non-negative double as m * 2^e (m, e integers).
 */
function decompose(w: number): { m: bigint; e: number } {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, w);
  const bits = view.getBigUint64(0);
  const exp = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  if (exp === 0) {
    return { m: frac, e: -1074 };
  }
  return { m: frac | (1n << 52n), e: exp - 1075 };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (typeof totalCents !== 'number' || !Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const share of shares) {
    if (typeof share !== 'object' || share === null) {
      throw new RangeError('each share must be an object');
    }
    if (typeof share.weight !== 'number' || !Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight for "${String(share.id)}" must be a finite number >= 0`);
    }
  }

  // Convert every weight to an exact integer over a common power-of-two scale,
  // so the rounding comparisons below are exact (no floating-point error).
  const parts = shares.map((s) => decompose(s.weight));
  const minE = Math.min(...parts.map((p) => p.e));
  const weights = parts.map((p) => p.m << BigInt(p.e - minE));

  const weightSum = weights.reduce((a, b) => a + b, 0n);
  if (weightSum === 0n) {
    throw new RangeError('at least one weight must be greater than 0');
  }

  const total = BigInt(totalCents);
  const floors = weights.map((w) => (total * w) / weightSum);
  const remainders = weights.map((w) => (total * w) % weightSum);

  const allocated = floors.reduce((a, b) => a + b, 0n);
  let leftover = Number(total - allocated); // always < shares.length

  // Largest remainder first; ties go to the earlier party.
  const order = shares.map((_, i) => i).sort((a, b) => {
    if (remainders[a] !== remainders[b]) {
      return remainders[a] > remainders[b] ? -1 : 1;
    }
    return a - b;
  });

  const extra = new Array<bigint>(shares.length).fill(0n);
  for (const i of order) {
    if (leftover === 0) break;
    extra[i] = 1n;
    leftover--;
  }

  return shares.map((s, i) => ({
    id: s.id,
    cents: Number(floors[i] + extra[i]),
  }));
}
