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

/** Returns x scaled by 100 as an integer, or throws if x is not a finite number with at most 2 decimals. */
function toHundredths(x: number, name: string): number {
  const scaled = x * 100;
  if (!Number.isFinite(x) || Math.abs(scaled - Math.round(scaled)) > 1e-7) {
    throw new RangeError(`${name} must be a finite number with at most 2 decimal places`);
  }
  return Math.round(scaled);
}

/** cents * (basisPoints / 10000), rounded half up to the nearest cent. Inputs are non-negative integers. */
function percentOfCents(cents: number, basisPoints: number): number {
  return Math.floor((2 * cents * basisPoints + 10000) / 20000);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountBasisPoints = toHundredths(discountPercent, 'discountPercent');
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative finite number');
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxRate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(taxRate) || taxRate < 0) {
      throw new RangeError('taxRatePercent must be a non-negative finite number');
    }
    const lineCents = toHundredths(item.unitPrice, 'unitPrice') * item.quantity;
    subtotalCents += lineCents;
    const lineDiscount = percentOfCents(lineCents, discountBasisPoints);
    discountCents += lineDiscount;
    const taxableCents = lineCents - lineDiscount;
    taxCents += percentOfCents(taxableCents, toHundredths(taxRate, 'taxRatePercent'));
  }
  const totalCents = subtotalCents - discountCents + taxCents;
  return { subtotalCents, discountCents, taxCents, totalCents };
}
