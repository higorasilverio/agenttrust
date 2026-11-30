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
 * Converts a non-negative decimal number with at most 2 decimal places into
 * integer hundredths (cents for dollars, hundredths of a percent for percentages).
 * Throws RangeError for anything else.
 */
function toHundredths(value: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
  const scaled = value * 100;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return BigInt(rounded);
}

/** Integer division of a non-negative numerator by a positive denominator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  const discountHundredths = toHundredths(discountPercent, 'discountPercent');
  if (discountHundredths > 10000n) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    const unitPriceCents = toHundredths(item.unitPrice, `${label}.unitPrice`);

    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be an integer >= 0`);
    }
    const taxRate = toHundredths(item.taxRatePercent ?? 0, `${label}.taxRatePercent`);

    // Gross line amount in cents (exact integer).
    const grossCents = unitPriceCents * BigInt(item.quantity);
    // Line discount, rounded half up to the cent.
    const lineDiscount = divRoundHalfUp(grossCents * discountHundredths, 10000n);
    const taxable = grossCents - lineDiscount;
    // Line tax on the discounted amount, rounded half up to the cent.
    const lineTax = divRoundHalfUp(taxable * taxRate, 10000n);

    subtotal += grossCents;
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
