export type LineItem = {
  /** Dollars, at most 2 decimal places. */
  unitPrice: number;
  quantity: number;
  /** Example: 8.25 means 8.25%. Default 0. */
  taxRatePercent?: number;
};

export type InvoiceOptions = {
  /** 0 to 100. Default 0. */
  discountPercent?: number;
};

export type Invoice = {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
};

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = options?.discountPercent ?? 0;
  const discScaled = percentToScaled(discountPercent, 'discountPercent');
  if (discScaled > 1_000_000n) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const { unitPrice, quantity, taxRatePercent = 0 } = item;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative number');
    }
    const priceCents = Math.round(unitPrice * 100);
    if (Math.abs(unitPrice * 100 - priceCents) > 1e-6) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxScaled = percentToScaled(taxRatePercent, 'taxRatePercent');

    const lineSub = BigInt(priceCents) * BigInt(quantity);
    const lineDisc = roundHalfUp(lineSub * discScaled, 1_000_000n);
    const lineTax = roundHalfUp((lineSub - lineDisc) * taxScaled, 1_000_000n);
    subtotal += lineSub;
    discount += lineDisc;
    tax += lineTax;
  }
  const total = subtotal - discount + tax;
  const out = [subtotal, discount, tax, total].map(Number);
  if (!out.every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return { subtotalCents: out[0], discountCents: out[1], taxCents: out[2], totalCents: out[3] };
}

/** Percent -> integer in units of 0.0001%. */
function percentToScaled(p: unknown, name: string): bigint {
  if (typeof p !== 'number' || !Number.isFinite(p) || p < 0) {
    throw new RangeError(`${name} must be a non-negative number`);
  }
  const s = Math.round(p * 10000);
  if (Math.abs(p * 10000 - s) > 1e-6) throw new RangeError(`${name} has too many decimal places`);
  return BigInt(s);
}

/** Round-half-up of n/den for non-negative n. */
function roundHalfUp(n: bigint, den: bigint): bigint {
  return (2n * n + den) / (2n * den);
}
