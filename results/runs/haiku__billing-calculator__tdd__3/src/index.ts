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

/** amountCents × percent / 100, rounded half up to a whole cent. Exact (BigInt). */
function percentOfCents(amountCents: number, percent: number): number {
  const hundredths = BigInt(Math.round(percent * 100));
  const numerator = BigInt(amountCents) * hundredths + 5000n;
  return Number(numerator / 10000n);
}

function assertValid(items: LineItem[], discountPercent: number): void {
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be between 0 and 100, got ${discountPercent}`);
  }
  for (const item of items) {
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError(`unitPrice must be a finite number >= 0, got ${item.unitPrice}`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError(`quantity must be a positive integer, got ${item.quantity}`);
    }
    const taxRatePercent = item.taxRatePercent ?? 0;
    if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
      throw new RangeError(`taxRatePercent must be a finite number >= 0, got ${taxRatePercent}`);
    }
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  assertValid(items, discountPercent);
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const taxRatePercent = item.taxRatePercent ?? 0;
    const lineSubtotal = Math.round(item.unitPrice * 100) * item.quantity;
    const lineDiscount = percentOfCents(lineSubtotal, discountPercent);
    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += percentOfCents(lineSubtotal - lineDiscount, taxRatePercent);
  }
  return {
    subtotalCents,
    discountCents,
    taxCents,
    totalCents: subtotalCents - discountCents + taxCents,
  };
}
