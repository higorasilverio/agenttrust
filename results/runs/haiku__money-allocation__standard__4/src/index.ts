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
 * Converts finite, non-negative weights to exact BigInt integers that share
 * one common power-of-two scale. This keeps every comparison exact, so
 * floating-point rounding cannot change which party gets a leftover cent.
 */
function exactWeights(shares: Share[]): bigint[] {
  const exps = shares.map((s) => {
    let w = s.weight;
    let k = 0;
    while (!Number.isInteger(w)) {
      w *= 2; // exact for doubles
      k++;
    }
    return { m: BigInt(w), k };
  });
  const maxK = exps.reduce((acc, e) => Math.max(acc, e.k), 0);
  return exps.map((e) => e.m << BigInt(maxK - e.k));
}

/** `totalCents` is a whole number of cents, never negative. */
export function allocate(totalCents: number, shares: Share[]): Allocation[] {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new RangeError('totalCents must be a non-negative integer');
  }
  for (const s of shares) {
    if (!Number.isFinite(s.weight) || s.weight < 0) {
      throw new RangeError(`weight of "${s.id}" must be a finite, non-negative number`);
    }
  }

  const weights = exactWeights(shares);
  const total = BigInt(totalCents);
  const sum = weights.reduce((acc, w) => acc + w, 0n);

  if (total > 0n && sum === 0n) {
    throw new RangeError('no party can receive the cents (empty list or all weights are 0)');
  }

  const result: Allocation[] = shares.map((s) => ({ id: s.id, cents: 0 }));
  if (total === 0n) return result;

  // Exact share = total * w / sum. Floor it, and keep the remainder as the fractional part.
  const floors: bigint[] = [];
  const remainders: bigint[] = [];
  for (const w of weights) {
    const numerator = total * w;
    floors.push(numerator / sum);
    remainders.push(numerator % sum);
  }

  const floorTotal = floors.reduce((acc, f) => acc + f, 0n);
  let leftover = total - floorTotal; // always less than the number of parties with weight > 0

  // Largest fractional part first; ties go to the earlier party in the list.
  const order = shares
    .map((_, i) => i)
    .filter((i) => weights[i] > 0n)
    .sort((a, b) => {
      if (remainders[a] !== remainders[b]) return remainders[a] > remainders[b] ? -1 : 1;
      return a - b;
    });

  const extra = new Array<bigint>(shares.length).fill(0n);
  for (const i of order) {
    if (leftover === 0n) break;
    extra[i] = 1n;
    leftover -= 1n;
  }

  for (let i = 0; i < shares.length; i++) {
    result[i].cents = Number(floors[i] + extra[i]);
  }
  return result;
}
