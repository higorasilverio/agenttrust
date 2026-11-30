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

/** Percentages are handled as integers in hundredths of a percent (8.25% -> 825). */
const PERCENT_SCALE = 100;
/** Percent of 100% expressed in hundredths of a percent, i.e. the divisor. */
const FULL_PERCENT_BP = 10000n;

/**
 * Converts a dollar amount with at most 2 decimal places to integer cents.
 * Throws RangeError on anything else.
 */
function dollarsToCents(dollars: number, name: string): number {
  if (typeof dollars !== 'number' || !Number.isFinite(dollars) || dollars < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const cents = Math.round(dollars * 100);
  // Exact check: cents / 100 is the nearest double to the decimal value, so it
  // equals the input only when the input has at most 2 decimal places.
  if (cents / 100 !== dollars) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`${name} is too large`);
  }
  return cents;
}

/**
 * Converts a percentage with at most 2 decimal places into integer hundredths
 * of a percent. Throws RangeError if out of [0, 100] or not representable.
 */
function percentToBasisPoints(percent: number, name: string): bigint {
  if (typeof percent !== 'number' || !Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new RangeError(`${name} must be a finite number from 0 to 100`);
  }
  const hundredths = Math.round(percent * PERCENT_SCALE);
  if (hundredths / PERCENT_SCALE !== percent) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return BigInt(hundredths);
}

/**
 * Multiplies `amount` by `basisPoints / 10000` and rounds half up to the
 * nearest integer. All inputs are non-negative, so the arithmetic is exact.
 */
function applyPercentHalfUp(amount: bigint, basisPoints: bigint): bigint {
  const numerator = amount * basisPoints;
  return (2n * numerator + FULL_PERCENT_BP) / (2n * FULL_PERCENT_BP);
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} is too large`);
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  const discountBp = percentToBasisPoints(discountPercent, 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`${label} must be an object`);
    }
    const quantity = item.quantity;
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const unitCents = dollarsToCents(item.unitPrice, `${label}.unitPrice`);
    const taxRatePercent = item.taxRatePercent ?? 0;
    const taxBp = percentToBasisPoints(taxRatePercent, `${label}.taxRatePercent`);

    const lineSubtotal = BigInt(unitCents) * BigInt(quantity);
    // Discount is applied to each line before tax; each line is rounded half up.
    const lineDiscount = applyPercentHalfUp(lineSubtotal, discountBp);
    const taxable = lineSubtotal - lineDiscount;
    const lineTax = applyPercentHalfUp(taxable, taxBp);

    subtotal += lineSubtotal;
    discount += lineDiscount;
    tax += lineTax;
  }

  const subtotalCents = toSafeNumber(subtotal, 'subtotal');
  const discountCents = toSafeNumber(discount, 'discount');
  const taxCents = toSafeNumber(tax, 'tax');
  const totalCents = toSafeNumber(subtotal - discount + tax, 'total');

  return { subtotalCents, discountCents, taxCents, totalCents };
}
