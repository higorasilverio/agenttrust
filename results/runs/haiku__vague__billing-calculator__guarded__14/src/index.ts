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
 * Converts a decimal number with at most `places` decimal places into an
 * exact scaled integer (e.g. 8.25 with places=2 -> 825). Throws RangeError
 * if the value is not finite or has more decimal places than allowed.
 */
function toScaledInteger(value: number, places: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const factor = 10 ** places;
  const scaled = Math.round(value * factor);
  if (Number(scaled / factor) !== value || !Number.isSafeInteger(scaled)) {
    throw new RangeError(`${name} must have at most ${places} decimal places`);
  }
  return BigInt(scaled);
}

/** Divides num by den (both non-negative BigInts), rounding half up. */
function divideRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent)) {
    throw new RangeError('discountPercent must be a finite number');
  }
  if (discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  // Hundredths of a percent, so the discount rate is exact.
  const discountHundredths = toScaledInteger(discountPercent, 2, 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }

    const unitCents = toScaledInteger(item.unitPrice, 2, `${label}.unitPrice`);
    if (unitCents < 0n) {
      throw new RangeError(`${label}.unitPrice must not be negative`);
    }

    if (
      typeof item.quantity !== 'number' ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 0
    ) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    const taxRatePercent = item.taxRatePercent ?? 0;
    if (typeof taxRatePercent !== 'number' || !Number.isFinite(taxRatePercent)) {
      throw new RangeError(`${label}.taxRatePercent must be a finite number`);
    }
    if (taxRatePercent < 0 || taxRatePercent > 100) {
      throw new RangeError(`${label}.taxRatePercent must be between 0 and 100`);
    }
    // Hundredths of a percent, so the tax rate is exact.
    const taxHundredths = toScaledInteger(taxRatePercent, 2, `${label}.taxRatePercent`);

    // Line gross in cents (exact: unit price in cents times integer quantity).
    const gross = unitCents * BigInt(item.quantity);

    // Discount applied to the line, rounded half up to the cent.
    // discountHundredths / 10000 is the discount fraction.
    const lineDiscount = divideRoundHalfUp(gross * discountHundredths, 10000n);
    const net = gross - lineDiscount;

    // Tax on the discounted line, rounded half up to the cent.
    const lineTax = divideRoundHalfUp(net * taxHundredths, 10000n);

    subtotal += gross;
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

  for (const value of Object.values(result)) {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError('invoice amount is too large to represent exactly');
    }
  }

  return result;
}
