export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact decomposition of a finite non-negative double into m / 2^k. */
function decompose(x: number): { m: bigint; k: number } {
  let k = 0;
  while (!Number.isInteger(x)) {
    x *= 2; // exact for doubles
    k++;
  }
  return { m: BigInt(x), k };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  for (const s of shares) {
    if (typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a finite non-negative number');
    }
  }
  const parts = shares.map((s) => decompose(s.weight));
  const K = parts.reduce((a, p) => Math.max(a, p.k), 0);
  const weights = parts.map((p) => p.m << BigInt(K - p.k));
  const sum = weights.reduce((a, b) => a + b, 0n);

  if (totalCents === 0) return shares.map((s) => ({ id: s.id, cents: 0 }));
  if (sum === 0n) throw new RangeError('nobody to allocate to');

  const total = BigInt(totalCents);
  const base = weights.map((w) => (total * w) / sum);
  const rem = weights.map((w) => (total * w) % sum);
  const left = Number(total - base.reduce((a, b) => a + b, 0n));

  const order = shares
    .map((_, i) => i)
    .sort((a, b) => (rem[a] === rem[b] ? a - b : rem[a] > rem[b] ? -1 : 1));
  const extra = new Array<number>(shares.length).fill(0);
  for (let j = 0; j < left; j++) extra[order[j]] = 1;

  return shares.map((s, i) => ({ id: s.id, cents: Number(base[i]) + extra[i] }));
}
