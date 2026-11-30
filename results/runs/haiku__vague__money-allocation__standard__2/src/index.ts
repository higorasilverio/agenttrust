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
 * Exact decomposition of a non-negative finite double: x = n / 2^e.
 * Doubles are dyadic rationals, so this is lossless.
 */
function toDyadic(x: number): { n: bigint; e: number } {
  let y = x;
  let e = 0;
  while (!Number.isInteger(y)) {
    y *= 2;
    e++;
  }
  return { n: BigInt(y), e };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const share of shares) {
    if (typeof share.weight !== 'number' || !Number.isFinite(share.weight) || share.weight < 0) {
      throw new RangeError(`weight for "${share.id}" must be a finite number >= 0`);
    }
  }

  // Convert every weight to an exact integer over a common power-of-two scale,
  // so the arithmetic below is exact (no floating-point rounding).
  const dyadics = shares.map((s) => toDyadic(s.weight));
  const scale = Math.max(0, ...dyadics.map((d) => d.e));
  const weights = dyadics.map((d) => d.n << BigInt(scale - d.e));
  const sum = weights.reduce((acc, w) => acc + w, 0n);
  if (sum === 0n) {
    throw new RangeError('at least one weight must be greater than 0');
  }

  const total = BigInt(totalCents);
  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const w of weights) {
    const numer = total * w;
    floors.push(numer / sum);
    remainders.push(numer % sum);
  }

  // Cents not handed out by flooring: each goes to the largest remainder,
  // ties going to the earlier party.
  let leftover = total - floors.reduce((acc, f) => acc + f, 0n);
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
