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
 * Writes a finite non-negative double as m * 2^-e exactly, with m a BigInt.
 * Multiplying by 2 is exact in binary floating point, so this loop terminates
 * after at most ~1074 steps and loses no precision.
 */
function toBinaryRational(w: number): { m: bigint; e: number } {
  let x = w;
  let e = 0;
  while (!Number.isInteger(x)) {
    x *= 2;
    e += 1;
  }
  return { m: BigInt(x), e };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError(`totalCents must be a non-negative safe integer, got ${totalCents}`);
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }

  let floatWeightSum = 0;
  for (const share of shares) {
    if (typeof share !== 'object' || share === null) {
      throw new RangeError('each share must be an object');
    }
    const w = share.weight;
    if (typeof w !== 'number' || !Number.isFinite(w) || w < 0) {
      throw new RangeError(`weight must be a finite non-negative number, got ${w}`);
    }
    floatWeightSum += w;
  }
  if (!Number.isFinite(floatWeightSum) || floatWeightSum <= 0) {
    throw new RangeError('the sum of weights must be a finite number greater than zero');
  }

  // Exact integer weights N_i proportional to the given weights (all scaled by the same 2^E).
  const parts = shares.map((s) => toBinaryRational(s.weight));
  const maxE = Math.max(...parts.map((p) => p.e));
  const scaled = parts.map((p) => p.m << BigInt(maxE - p.e));
  const W = scaled.reduce((a, b) => a + b, 0n);
  if (W === 0n) {
    throw new RangeError('the sum of weights must be greater than zero');
  }

  // Exact floor of each ideal part and exact remainder, using integer arithmetic only.
  const T = BigInt(totalCents);
  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const n of scaled) {
    const product = T * n;
    floors.push(product / W);
    remainders.push(product % W);
  }

  // Leftover cents go one each to the largest rounding losses; ties go to earlier parties.
  const order = shares.map((_, i) => i).sort((a, b) => {
    if (remainders[a] !== remainders[b]) return remainders[a] > remainders[b] ? -1 : 1;
    return a - b;
  });

  let leftover = T - floors.reduce((a, b) => a + b, 0n);
  for (let k = 0; leftover > 0n; k = (k + 1) % order.length) {
    floors[order[k]] += 1n;
    leftover -= 1n;
  }

  return shares.map((share, i) => ({ id: share.id, cents: Number(floors[i]) }));
}
