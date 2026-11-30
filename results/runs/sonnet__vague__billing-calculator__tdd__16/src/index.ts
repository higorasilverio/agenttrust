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

/** Converts a finite, non-negative number with at most 2 decimals to an integer count of hundredths. */
function toHundredths(value: unknown, name: string, max = Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be a finite number between 0 and ${max}`);
  }
  const scaled = Math.round(value * 100);
  if (Math.abs(value * 100 - scaled) > 1e-6) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return scaled;
}

/** round-half-up of (amount * basisPoints / 10000), using integers only. */
function percentOf(amount: number, basisPoints: number): number {
  const product = amount * basisPoints;
  if (!Number.isSafeInteger(2 * product)) throw new RangeError('amount too large');
  return Math.floor((2 * product + 10000) / 20000);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  const discountBp = toHundredths(options?.discountPercent ?? 0, 'discountPercent', 100);
  for (const item of items) {
    const quantity = item?.quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const lineCents = toHundredths(item.unitPrice, 'unitPrice') * quantity;
    const rateBp = toHundredths(item.taxRatePercent ?? 0, 'taxRatePercent');
    const lineDiscount = percentOf(lineCents, discountBp);
    const netCents = lineCents - lineDiscount;
    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += percentOf(netCents, rateBp);
  }
  return {
    subtotalCents,
    discountCents,
    taxCents,
    totalCents: subtotalCents - discountCents + taxCents,
  };
}
