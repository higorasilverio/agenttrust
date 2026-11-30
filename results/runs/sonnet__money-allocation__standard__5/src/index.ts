export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Converts a finite non-negative double to [n, k] with value = n / 2^k, exactly. */
function toFraction(w: number): [bigint, number] {
  let k = 0;
  while (!Number.isInteger(w)) {
    w *= 2; // exact for doubles
    k++;
  }
  return [BigInt(w), k];
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  for (const s of shares) {
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weight must be a non-negative finite number');
    }
  }
  const fr = shares.map((s) => toFraction(s.weight));
  const K = fr.reduce((m, [, k]) => Math.max(m, k), 0);
  const W = fr.map(([n, k]) => n << BigInt(K - k));
  const sum = W.reduce((a, b) => a + b, 0n);
  if (sum === 0n) {
    if (totalCents > 0) throw new RangeError('nobody to allocate to');
    return shares.map((s) => ({ id: s.id, cents: 0 }));
  }
  const total = BigInt(totalCents);
  const cents = W.map((w) => (total * w) / sum);
  const rem = W.map((w) => (total * w) % sum);
  const left = Number(total - cents.reduce((a, b) => a + b, 0n));
  const order = shares
    .map((_, i) => i)
    .sort((a, b) => (rem[a] === rem[b] ? a - b : rem[a] > rem[b] ? -1 : 1));
  for (let j = 0; j < left; j++) cents[order[j]] += 1n;
  return shares.map((s, i) => ({ id: s.id, cents: Number(cents[i]) }));
}
