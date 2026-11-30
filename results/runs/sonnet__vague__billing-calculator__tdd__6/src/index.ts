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

/** Converts a number with at most 2 decimals to an integer (x * 100), or throws. */
function toHundredths(value: number, max: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be a number between 0 and ${max}`);
  }
  const scaled = Math.round(value * 100);
  if (Math.abs(value * 100 - scaled) > 1e-6) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return scaled;
}

function checkSafe(n: number): number {
  if (!Number.isSafeInteger(n)) throw new RangeError('amount too large');
  return n;
}

/** cents * (basisPoints / 10000), rounded half up, using integer math only. */
function percentOf(cents: number, basisPoints: number): number {
  return Math.floor(checkSafe(cents * basisPoints + 5000) / 10000);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountBp = toHundredths(options?.discountPercent ?? 0, 100, 'discountPercent');
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const priceCents = toHundredths(item?.unitPrice, Number.MAX_SAFE_INTEGER, 'unitPrice');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxBp = toHundredths(item.taxRatePercent ?? 0, Number.MAX_SAFE_INTEGER, 'taxRatePercent');
    const lineCents = checkSafe(priceCents * item.quantity);
    const lineDiscount = percentOf(lineCents, discountBp);
    subtotalCents = checkSafe(subtotalCents + lineCents);
    discountCents += lineDiscount;
    taxCents = checkSafe(taxCents + percentOf(lineCents - lineDiscount, taxBp));
  }
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}
