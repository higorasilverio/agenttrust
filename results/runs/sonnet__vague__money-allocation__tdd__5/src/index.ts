export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (shares.length === 0) throw new RangeError('shares must not be empty');
  for (const x of shares) {
    if (!Number.isFinite(x.weight) || x.weight < 0) {
      throw new RangeError('weights must be finite and non-negative');
    }
  }

  const weights = toScaledIntegers(shares.map((x) => x.weight));
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new RangeError('weights must not all be zero');

  const total = BigInt(totalCents);
  const parts = weights.map((w, index) => ({
    index,
    floor: (total * w) / sum,
    lost: (total * w) % sum,
  }));

  let leftover = Number(total - parts.reduce((a, p) => a + p.floor, 0n));
  const cents = parts.map((p) => p.floor);
  const order = [...parts].sort((a, b) =>
    a.lost === b.lost ? a.index - b.index : a.lost > b.lost ? -1 : 1,
  );
  for (const p of order) {
    if (leftover-- <= 0) break;
    cents[p.index] += 1n;
  }

  return shares.map((x, i) => ({ id: x.id, cents: Number(cents[i]) }));
}

/** Converts decimal weights to integers with a common scale, exactly. */
function toScaledIntegers(weights: number[]): bigint[] {
  const decimals = weights.map((w) => w.toFixed(20).replace(/0+$/, '').replace(/\.$/, ''));
  const scale = Math.max(0, ...decimals.map((d) => (d.split('.')[1] ?? '').length));
  return decimals.map((d) => {
    const [int, frac = ''] = d.split('.');
    return BigInt(int + frac.padEnd(scale, '0'));
  });
}
