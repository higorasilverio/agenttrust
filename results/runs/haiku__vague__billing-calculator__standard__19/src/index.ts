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

/** Percentages are carried as integers scaled by 10^6 (so 8.25% -> 8_250_000). */
const PERCENT_SCALE = 1_000_000;
/** 100 percent, scaled by PERCENT_SCALE. Dividing by this yields a fraction. */
const FRACTION_DENOMINATOR = 100n * BigInt(PERCENT_SCALE);

/** Integer division of non-negative a by positive b, rounding half up. */
function roundDiv(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

function requireFiniteNonNegative(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
}

/** Converts a dollar amount with at most 2 decimals to integer cents. */
function dollarsToCents(dollars: number): bigint {
  requireFiniteNonNegative(dollars, 'unitPrice');
  const scaled = dollars * 100;
  const cents = Math.round(scaled);
  if (Math.abs(scaled - cents) > 1e-6) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError('unitPrice is too large');
  }
  return BigInt(cents);
}

/** Converts a percentage with at most 6 decimals to an integer scaled by PERCENT_SCALE. */
function percentToScaled(percent: number, name: string): bigint {
  requireFiniteNonNegative(percent, name);
  const scaled = percent * PERCENT_SCALE;
  const integer = Math.round(scaled);
  if (Math.abs(scaled - integer) > 1e-3) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  if (!Number.isSafeInteger(integer)) {
    throw new RangeError(`${name} is too large`);
  }
  return BigInt(integer);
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

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent) ||
      discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = percentToScaled(discountPercent, 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be an integer >= 0');
    }
    const unitCents = dollarsToCents(item.unitPrice);
    const taxScaled = percentToScaled(item.taxRatePercent ?? 0, 'taxRatePercent');

    const gross = unitCents * BigInt(item.quantity);
    // Discount is applied per line, rounded half up to the cent.
    const lineDiscount = roundDiv(gross * discountScaled, FRACTION_DENOMINATOR);
    const net = gross - lineDiscount;
    // Tax is computed on the discounted line, rounded half up to the cent.
    const lineTax = roundDiv(net * taxScaled, FRACTION_DENOMINATOR);

    subtotal += gross;
    discount += lineDiscount;
    tax += lineTax;
  }

  const total = subtotal - discount + tax;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotal'),
    discountCents: toSafeNumber(discount, 'discount'),
    taxCents: toSafeNumber(tax, 'tax'),
    totalCents: toSafeNumber(total, 'total'),
  };
}
