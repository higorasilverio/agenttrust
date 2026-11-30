export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Exact representation of a finite non-negative double as mant * 2^-exp. */
function toExact(w: number): { mant: bigint; exp: number } {
  let x = w;
  let exp = 0;
  while (!Number.isInteger(x)) {
    x *= 2;
    exp++;
  }
  return { mant: BigInt(x), exp };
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
      throw new RangeError('weight must be a finite non-negative number');
    }
  }

  const exact = shares.map((s) => toExact(s.weight));
  const maxExp = exact.reduce((m, e) => Math.max(m, e.exp), 0);
  const weights = exact.map((e) => e.mant << BigInt(maxExp - e.exp));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('total weight must be positive');

  const total = BigInt(totalCents);
  const parts = weights.map((w, i) => {
    const num = total * w;
    return { i, floor: num / sum, rem: num % sum }; // rem/sum is the rounding loss
  });
  const left = Number(total - parts.reduce((a, p) => a + p.floor, 0n));

  const order = [...parts].sort((a, b) =>
    a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1,
  );
  const extra = new Set(order.slice(0, left).map((p) => p.i));

  return parts.map((p) => ({
    id: shares[p.i].id,
    cents: Number(p.floor) + (extra.has(p.i) ? 1 : 0),
  }));
}
