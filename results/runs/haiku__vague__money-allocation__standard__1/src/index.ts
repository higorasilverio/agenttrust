export type Share = {
  id: string;
  /** Relative size of this party's part. Example: weights 1 and 3 mean 25% and 75%. */
  weight: number;
};

export type Allocation = {
  id: string;
  cents: number;
};

/** Decompose a finite, non-negative double into [mantissa, exponent] with value = mantissa / 2^exponent. */
function toBinaryFraction(w: number): { num: bigint; exp: number } {
  let x = w;
  let exp = 0;
  // Doubling is exact for doubles, and any finite double becomes an integer within ~1074 doublings.
  while (!Number.isInteger(x)) {
    x *= 2;
    exp++;
  }
  return { num: BigInt(x), exp };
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
    if (typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError(`weight for "${s.id}" must be a finite, non-negative number`);
    }
  }

  // Put every weight over the same power of two so they become exact integers.
  const fractions = shares.map((s) => toBinaryFraction(s.weight));
  const maxExp = fractions.reduce((m, f) => Math.max(m, f.exp), 0);
  const weights = fractions.map((f) => f.num << BigInt(maxExp - f.exp));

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

  // Remainders share the denominator totalWeight, so comparing them directly is exact.
  // The leftover cents equal sum(remainders) / totalWeight, which is less than the number of shares.
  const leftover = total - floors.reduce((a, b) => a + b, 0n);
  const order = shares.map((_, i) => i);
  order.sort((a, b) => {
    if (remainders[a] !== remainders[b]) return remainders[a] > remainders[b] ? -1 : 1;
    return a - b;
  });

  const extra = new Array<bigint>(shares.length).fill(0n);
  for (let k = 0n; k < leftover; k++) {
    extra[order[Number(k)]] = 1n;
  }

  return shares.map((s, i) => ({
    id: s.id,
    cents: Number(floors[i] + extra[i]),
  }));
}
