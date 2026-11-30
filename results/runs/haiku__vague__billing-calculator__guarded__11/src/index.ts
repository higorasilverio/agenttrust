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

/** Percentages are stored as integers in hundredths of a percent (8.25% -> 825). 100% = 10000. */
const HUNDRED_PERCENT = 10000n;

/**
 * Converts a decimal number with at most `places` decimal places into an exact
 * integer scaled by 10^places. Throws RangeError if the value has more decimals
 * or is not finite / not safely representable.
 */
function toScaledInteger(value: number, places: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const scaled = value * 10 ** places;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6 || !Number.isSafeInteger(rounded)) {
    throw new RangeError(`${name} must have at most ${places} decimal places`);
  }
  return BigInt(rounded);
}

/** Integer division of a non-negative numerator by a positive denominator, rounding half up. */
function divideRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function assertNonNegative(value: bigint, name: string): void {
  if (value < 0n) {
    throw new RangeError(`${name} must not be negative`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  const discountHundredths = toScaledInteger(discountPercent, 2, 'discountPercent');
  if (discountHundredths < 0n || discountHundredths > HUNDRED_PERCENT) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (typeof item !== 'object' || item === null) {
      throw new RangeError('each item must be an object');
    }

    const unitCents = toScaledInteger(item.unitPrice, 2, 'unitPrice');
    assertNonNegative(unitCents, 'unitPrice');

    if (typeof item.quantity !== 'number' || !Number.isSafeInteger(item.quantity)) {
      throw new RangeError('quantity must be a safe integer');
    }
    if (item.quantity < 0) {
      throw new RangeError('quantity must not be negative');
    }

    const taxRate = toScaledInteger(item.taxRatePercent ?? 0, 2, 'taxRatePercent');
    assertNonNegative(taxRate, 'taxRatePercent');

    // Exact line amount in cents (unit price has at most 2 decimals, quantity is an integer).
    const lineGross = unitCents * BigInt(item.quantity);
    // Discount is applied per line, rounded half up to the cent, before tax.
    const lineDiscount = divideRoundHalfUp(lineGross * discountHundredths, HUNDRED_PERCENT);
    const lineNet = lineGross - lineDiscount;
    // Tax is computed on the discounted line, rounded half up to the cent.
    const lineTax = divideRoundHalfUp(lineNet * taxRate, HUNDRED_PERCENT);

    subtotal += lineGross;
    discount += lineDiscount;
    tax += lineTax;
  }

  const total = subtotal - discount + tax;

  const result: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };

  for (const [key, value] of Object.entries(result)) {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`${key} is out of the safe integer range`);
    }
  }

  return result;
}
