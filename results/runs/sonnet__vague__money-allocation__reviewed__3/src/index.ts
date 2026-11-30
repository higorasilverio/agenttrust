export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact representation of a finite non-negative double as m / 2^k. */
function toScaled(w: number): { m: bigint; k: number } {
  let k = 0;
  let x = w;
  while (!Number.isInteger(x)) {
    x *= 2; // exact for doubles
    k++;
  }
  return { m: BigInt(x), k };
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const s of shares) {
    if (!s || typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError('weights must be finite and non-negative');
    }
  }
  const scaled = shares.map((s) => toScaled(s.weight));
  const K = scaled.reduce((m, s) => (s.k > m ? s.k : m), 0);
  const W = scaled.map((s) => s.m << BigInt(K - s.k));
  const sum = W.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('total weight must be positive');

  const total = BigInt(totalCents);
  const floors = W.map((w) => (total * w) / sum);
  const rems = W.map((w) => (total * w) % sum);
  const left = Number(total - floors.reduce((a, b) => a + b, 0n));

  const order = shares
    .map((_, i) => i)
    .sort((a, b) => (rems[a] === rems[b] ? a - b : rems[a] > rems[b] ? -1 : 1));
  const cents = floors.map(Number);
  for (let j = 0; j < left; j++) cents[order[j]]++;

  return shares.map((s, i) => ({ id: s.id, cents: cents[i] }));
}
