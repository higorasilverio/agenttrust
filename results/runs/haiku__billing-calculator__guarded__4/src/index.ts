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

/**
 * Converts a value with at most 2 decimal places to an integer scaled by 100
 * (dollars -> cents, or percent -> hundredths of a percent). Math.round removes
 * the tiny binary floating point error (e.g. 19.99 * 100 = 1998.9999999999998).
 */
function scaleBy100(value: number): bigint {
  return BigInt(Math.round(value * 100));
}

/** Integer division of non-negative bigints, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function validateItems(items: LineItem[]): void {
  for (const item of items) {
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError(`unitPrice must be a finite non-negative number, got ${item.unitPrice}`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError(`quantity must be a positive integer, got ${item.quantity}`);
    }
    const tax = item.taxRatePercent ?? 0;
    if (!Number.isFinite(tax) || tax < 0) {
      throw new RangeError(`taxRatePercent must be a finite non-negative number, got ${tax}`);
    }
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be a finite number between 0 and 100, got ${discountPercent}`);
  }
  validateItems(items);

  const discountHundredths = scaleBy100(discountPercent);
  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const unitCents = scaleBy100(item.unitPrice);
    const lineSubtotal = unitCents * BigInt(item.quantity);
    // Percent is in hundredths, so divide by 100 (percent) * 100 (hundredths) = 10000.
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountHundredths, 10000n);
    const taxHundredths = scaleBy100(item.taxRatePercent ?? 0);
    const lineTax = divRoundHalfUp((lineSubtotal - lineDiscount) * taxHundredths, 10000n);

    subtotal += lineSubtotal;
    discount += lineDiscount;
    tax += lineTax;
  }

  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
}
