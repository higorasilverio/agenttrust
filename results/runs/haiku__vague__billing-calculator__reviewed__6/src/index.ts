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

/** Percent values are carried as integers in units of 1/100 of a percent. */
const PERCENT_SCALE = 100n;
/** Divisor for (cents * percentUnits): cents * (x/100) / 100 => divide by 10_000. */
const PERCENT_DIVISOR = 10_000n;

/**
 * Converts a decimal number to an integer count of 1/100 units (e.g. dollars -> cents,
 * percent -> hundredths of a percent). Throws RangeError if the value is not finite or
 * has more than 2 decimal places.
 */
function toHundredths(value: unknown, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const scaled = value * 100;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return BigInt(rounded);
}

/** Integer division of a non-negative numerator by a positive divisor, rounding half up. */
function divRoundHalfUp(numerator: bigint, divisor: bigint): bigint {
  return (2n * numerator + divisor) / (2n * divisor);
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} is out of range`);
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  const discountPercent = options?.discountPercent ?? 0;
  const discountUnits = toHundredths(discountPercent, 'discountPercent');
  if (discountUnits < 0n || discountUnits > 100n * PERCENT_SCALE) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  items.forEach((item, index) => {
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }
    const priceCents = toHundredths(item.unitPrice, `${label}.unitPrice`);
    if (priceCents < 0n) {
      throw new RangeError(`${label}.unitPrice must not be negative`);
    }
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const taxRate = item.taxRatePercent ?? 0;
    const taxUnits = toHundredths(taxRate, `${label}.taxRatePercent`);
    if (taxUnits < 0n || taxUnits > 100n * PERCENT_SCALE) {
      throw new RangeError(`${label}.taxRatePercent must be between 0 and 100`);
    }

    const lineSubtotal = priceCents * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountUnits, PERCENT_DIVISOR);
    const lineNet = lineSubtotal - lineDiscount;
    const lineTax = divRoundHalfUp(lineNet * taxUnits, PERCENT_DIVISOR);

    subtotal += lineSubtotal;
    discount += lineDiscount;
    tax += lineTax;
  });

  const total = subtotal - discount + tax;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotal'),
    discountCents: toSafeNumber(discount, 'discount'),
    taxCents: toSafeNumber(tax, 'tax'),
    totalCents: toSafeNumber(total, 'total'),
  };
}
