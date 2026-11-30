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

/** An exact decimal: value = digits / 10^scale, with scale >= 0. */
type Decimal = { digits: bigint; scale: number };

/**
 * Reads a finite number exactly, using its shortest round-trip decimal form
 * (so 0.29 is 29/10^2, not the binary approximation). Throws RangeError otherwise.
 */
function toDecimal(value: unknown, name: string): Decimal {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} is not a valid number`);
  }
  const sign = match[1] === '-' ? -1n : 1n;
  const fraction = match[3] ?? '';
  const exponent = match[4] ? parseInt(match[4], 10) : 0;
  let digits = BigInt(match[2] + fraction);
  let scale = fraction.length - exponent;
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { digits: sign * digits, scale };
}

/** Converts a dollar amount to whole cents. Throws RangeError if it is not a whole number of cents. */
function dollarsToCents(value: unknown, name: string): bigint {
  const { digits, scale } = toDecimal(value, name);
  if (scale <= 2) {
    return digits * 10n ** BigInt(2 - scale);
  }
  const divisor = 10n ** BigInt(scale - 2);
  if (digits % divisor !== 0n) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return digits / divisor;
}

/** Rounds num / den half up to the nearest integer. Requires num >= 0 and den > 0. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discount = toDecimal(options.discountPercent ?? 0, 'discountPercent');
  if (discount.digits < 0n || discount.digits > 100n * 10n ** BigInt(discount.scale)) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  // Percentage p = digits / 10^scale, so a fraction of x is x * digits / (100 * 10^scale).
  const percentDen = (d: Decimal) => 100n * 10n ** BigInt(d.scale);

  let subtotal = 0n;
  let totalDiscount = 0n;
  let totalTax = 0n;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const label = `items[${i}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }

    const price = dollarsToCents(item.unitPrice, `${label}.unitPrice`);
    if (price < 0n) {
      throw new RangeError(`${label}.unitPrice must not be negative`);
    }

    const quantity = item.quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    const rate = toDecimal(item.taxRatePercent ?? 0, `${label}.taxRatePercent`);
    if (rate.digits < 0n) {
      throw new RangeError(`${label}.taxRatePercent must not be negative`);
    }

    // Each line is rounded half up to the cent, then the lines are summed.
    // Discount is applied to the line before tax.
    const gross = price * BigInt(quantity);
    const lineDiscount = roundHalfUp(gross * discount.digits, percentDen(discount));
    const net = gross - lineDiscount;
    const lineTax = roundHalfUp(net * rate.digits, percentDen(rate));

    subtotal += gross;
    totalDiscount += lineDiscount;
    totalTax += lineTax;
  }

  return {
    subtotalCents: toSafeCents(subtotal, 'subtotalCents'),
    discountCents: toSafeCents(totalDiscount, 'discountCents'),
    taxCents: toSafeCents(totalTax, 'taxCents'),
    totalCents: toSafeCents(subtotal - totalDiscount + totalTax, 'totalCents'),
  };
}

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/** Converts an exact cent amount to a number. Throws RangeError rather than returning an inexact value. */
function toSafeCents(value: bigint, name: string): number {
  if (value > MAX_SAFE || value < -MAX_SAFE) {
    throw new RangeError(`${name} exceeds the exactly representable range (Number.MAX_SAFE_INTEGER cents)`);
  }
  return Number(value);
}
