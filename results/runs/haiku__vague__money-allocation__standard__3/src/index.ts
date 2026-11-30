export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact integer numerator for a finite, non-negative double, scaled by 2^scaleExp. */
/** Smallest k such that x * 2^k is an integer. Multiplying by 2 is exact, so this is exact too. */
function binaryExponent(x: number): number {
  let e = 0;
  let v = x;
  while (!Number.isInteger(v)) {
    v *= 2;
    e++;
  }
  return e;
}

/** Exact integer value of x * 2^scaleExp (requires scaleExp >= binaryExponent(x)). */
function toScaledBigInt(x: number, scaleExp: number): bigint {
  const e = binaryExponent(x);
  let v = x;
  for (let i = 0; i < e; i++) v *= 2; // exact; avoids overflow from scaling by 2^scaleExp directly
  return BigInt(v) << BigInt(scaleExp - e);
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
    if (typeof share.weight !== 'number' || !Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight for "${share.id}" must be a finite non-negative number`);
    }
  }

  // Convert weights to exact integers over a common power-of-two denominator,
  // so the rounding decisions below are exact (no floating-point error).
  let scaleExp = 0;
  for (const share of shares) {
    scaleExp = Math.max(scaleExp, binaryExponent(share.weight));
  }
  const weights = shares.map((s) => toScaledBigInt(s.weight, scaleExp));
  const totalWeight = weights.reduce((a, b) => a + b, 0n);
  if (totalWeight === 0n) {
    throw new RangeError('at least one weight must be positive');
  }

  const total = BigInt(totalCents);
  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const w of weights) {
    const product = total * w;
    floors.push(product / totalWeight);
    remainders.push(product % totalWeight);
  }

  let leftover = total - floors.reduce((a, b) => a + b, 0n);

  // Hand out leftover cents one each, to the largest remainders; ties go to earlier parties.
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
