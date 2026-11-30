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

/** Percent (at most 2 decimals) as integer hundredths of a percent. */
const toHundredths = (percent: number): number => Math.round(percent * 100);

/** Integer division of a non-negative numerator by 10000 (percent × hundredths), rounding half up. */
const roundHalfUpBy10000 = (numerator: number): number => Math.floor((numerator * 2 + 10000) / 20000);

function assertValidItem(item: LineItem): void {
  if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
    throw new RangeError('unitPrice must be a finite, non-negative number');
  }
  if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
    throw new RangeError('quantity must be a positive integer');
  }
  const taxRate = item.taxRatePercent ?? 0;
  if (!Number.isFinite(taxRate) || taxRate < 0) {
    throw new RangeError('taxRatePercent must be a finite, non-negative number');
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discount = options.discountPercent ?? 0;
  if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
    throw new RangeError('discountPercent must be a finite number from 0 to 100');
  }
  const discountPct = toHundredths(discount);

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    assertValidItem(item);
    const lineSubtotal = Math.round(item.unitPrice * 100) * item.quantity;
    const lineDiscount = roundHalfUpBy10000(lineSubtotal * discountPct);
    const taxPct = toHundredths(item.taxRatePercent ?? 0);
    const lineTax = roundHalfUpBy10000((lineSubtotal - lineDiscount) * taxPct);
    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }
  return {
    subtotalCents,
    discountCents,
    taxCents,
    totalCents: subtotalCents - discountCents + taxCents,
  };
}
