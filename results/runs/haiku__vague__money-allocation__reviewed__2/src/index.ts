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
 * Converts a finite, non-negative double into an exact integer numerator
 * over 2^k, returned as [numerator, k]. Doubles are dyadic rationals, so
 * this loses nothing.
 */
function toDyadic(x: number): [bigint, number] {
  let k = 0;
  let v = x;
  while (!Number.isInteger(v)) {
    v *= 2; // exact for doubles: only changes the exponent
    k++;
  }
  return [BigInt(v), k];
}

/**
 * Splits `totalCents` between the parties by weight, rounding every share
 * down. The leftover cents go one each to the parties that lost the most in
 * rounding (largest exact fractional remainder); ties go to the earlier party.
 * The parts always sum to `totalCents`.
 *
 * `totalCents` is a whole number of cents, never negative.
 */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative safe integer');
  }
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new RangeError('shares must be a non-empty array');
  }
  for (const s of shares) {
    if (typeof s !== 'object' || s === null) {
      throw new RangeError('each share must be an object');
    }
    if (typeof s.weight !== 'number' || !Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError(`weight for "${s.id}" must be a finite, non-negative number`);
    }
  }

  // Put every weight over a common power-of-two denominator so all
  // arithmetic below is exact integer arithmetic.
  const dyadic = shares.map((s) => toDyadic(s.weight));
  const maxK = dyadic.reduce((m, [, k]) => Math.max(m, k), 0);
  const weights = dyadic.map(([num, k]) => num << BigInt(maxK - k));

  const totalWeight = weights.reduce((a, w) => a + w, 0n);
  if (totalWeight === 0n) {
    throw new RangeError('at least one weight must be positive');
  }

  const total = BigInt(totalCents);
  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const w of weights) {
    const product = total * w;
    floors.push(product / totalWeight);
    remainders.push(product % totalWeight); // lost fraction = remainder / totalWeight
  }

  let leftover = total - floors.reduce((a, f) => a + f, 0n);

  // Indices sorted by biggest lost fraction first; ties keep list order.
  const order = shares.map((_, i) => i).sort((a, b) => {
    if (remainders[a] !== remainders[b]) return remainders[a] > remainders[b] ? -1 : 1;
    return a - b;
  });

  // Each remainder is < totalWeight, so leftover < shares.length: one pass suffices.
  for (const i of order) {
    if (leftover === 0n) break;
    if (weights[i] === 0n) continue; // a zero-weight party is owed nothing extra
    floors[i] += 1n;
    leftover -= 1n;
  }

  return shares.map((s, i) => ({ id: s.id, cents: Number(floors[i]) }));
}
