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
 * Converts a decimal number to an exact integer scaled by 10^decimals.
 * Throws RangeError if the value is not finite, is negative, or has more
 * than `decimals` decimal places.
 */
function toScaledBigInt(value: number, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const factor = 10 ** decimals;
  const scaled = value * factor;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6 || !Number.isSafeInteger(rounded)) {
    throw new RangeError(`${name} must have at most ${decimals} decimal places and fit in a safe integer`);
  }
  return BigInt(rounded);
}

/** Divides a non-negative numerator by a positive denominator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} exceeds the safe integer range`);
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  // Discount percent in hundredths of a percent (e.g. 10 -> 1000).
  // Only `undefined` means "use the default"; null is invalid input.
  const discountPercent = options.discountPercent === undefined ? 0 : options.discountPercent;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountBps = toScaledBigInt(discountPercent, 2, 'discountPercent'); // units of 1/10000

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const [index, item] of items.entries()) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`items[${index}] must be an object`);
    }
    const label = `items[${index}]`;

    const unitCents = toScaledBigInt(item.unitPrice, 2, `${label}.unitPrice`);
    if (typeof item.quantity !== 'number' || !Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const quantity = BigInt(item.quantity);

    const taxPercent = item.taxRatePercent === undefined ? 0 : item.taxRatePercent;
    if (typeof taxPercent !== 'number' || !Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
      throw new RangeError(`${label}.taxRatePercent must be between 0 and 100`);
    }
    const taxBps = toScaledBigInt(taxPercent, 2, `${label}.taxRatePercent`); // units of 1/10000

    const lineSubtotal = unitCents * quantity;
    // Discount is applied per line, rounded half up to the cent.
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountBps, 10000n);
    const taxable = lineSubtotal - lineDiscount;
    // Tax is applied per line on the discounted amount, rounded half up to the cent.
    const lineTax = divRoundHalfUp(taxable * taxBps, 10000n);

    subtotal += lineSubtotal;
    discount += lineDiscount;
    tax += lineTax;
  }

  const total = subtotal - discount + tax;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotalCents'),
    discountCents: toSafeNumber(discount, 'discountCents'),
    taxCents: toSafeNumber(tax, 'taxCents'),
    totalCents: toSafeNumber(total, 'totalCents'),
  };
}
