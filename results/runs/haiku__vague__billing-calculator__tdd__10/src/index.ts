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

/** Integer division of non-negative integers, rounding half up. */
function divRoundHalfUp(numerator: number, denominator: number): number {
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

function assertNonNegativeFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
}

/** Converts a dollar amount with at most 2 decimal places to integer cents. */
function dollarsToCents(dollars: number): number {
  assertNonNegativeFinite(dollars, 'unitPrice');
  const cents = Math.round(dollars * 100);
  if (Math.abs(dollars * 100 - cents) > 1e-7) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return cents;
}

/** Converts a percentage (e.g. 8.25) to integer hundredths of a percent (825). */
function percentToHundredths(percent: number, name: string): number {
  assertNonNegativeFinite(percent, name);
  return Math.round(percent * 100);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountBp = percentToHundredths(discountPercent, 'discountPercent');

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const unitCents = dollarsToCents(item.unitPrice);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxBp = percentToHundredths(item.taxRatePercent ?? 0, 'taxRatePercent');

    // Discount is applied to the line first; tax is then charged on the discounted line.
    const lineCents = unitCents * item.quantity;
    const lineDiscount = divRoundHalfUp(lineCents * discountBp, 10000);
    const lineTax = divRoundHalfUp((lineCents - lineDiscount) * taxBp, 10000);

    subtotalCents += lineCents;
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
