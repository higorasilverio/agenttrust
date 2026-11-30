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

/** An exact decimal value: value = num / 10^scale. */
type Decimal = { num: bigint; scale: number };

/**
 * Converts a finite JS number to an exact decimal using its shortest
 * round-trip representation (so 8.25 becomes 825 / 10^2, not a binary float).
 */
function toDecimal(value: number, name: string): Decimal {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} is not a valid number`);
  }
  const [, sign, intPart, fracPart = '', expPart = '0'] = match;
  const digits = BigInt(intPart + fracPart) * (sign === '-' ? -1n : 1n);
  let scale = fracPart.length - Number(expPart);
  let num = digits;
  if (scale < 0) {
    num *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { num, scale };
}

function pow10(n: number): bigint {
  return 10n ** BigInt(n);
}

/** Integer division of non-negative numerator by positive denominator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function assertNonNegativeInteger(value: unknown, name: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer`);
  }
}

function assertPercent(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
    throw new RangeError(`${name} must be between 0 and 100`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  assertPercent(discountPercent, 'discountPercent');
  const discount = toDecimal(discountPercent, 'discountPercent');
  // Discount fraction = discount.num / (10^discount.scale * 100)
  const discountDenom = pow10(discount.scale) * 100n;

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`${label} must be an object`);
    }

    const { unitPrice, quantity } = item;
    const taxRatePercent = item.taxRatePercent ?? 0;

    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError(`${label}.unitPrice must be a non-negative number`);
    }
    assertNonNegativeInteger(quantity, `${label}.quantity`);
    assertPercent(taxRatePercent, `${label}.taxRatePercent`);

    // Price in cents must be a whole number: unitPrice has at most 2 decimal places.
    const price = toDecimal(unitPrice, `${label}.unitPrice`);
    const priceTimes100 = price.num * 100n;
    if (priceTimes100 % pow10(price.scale) !== 0n) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = priceTimes100 / pow10(price.scale);

    // Line subtotal in cents (exact integer).
    const lineCents = unitCents * BigInt(quantity);

    // Invoice discount applied to the line, rounded half up to the cent.
    const lineDiscount = divRoundHalfUp(lineCents * discount.num, discountDenom);
    const discounted = lineCents - lineDiscount;

    // Line tax on the discounted amount, rounded half up to the cent.
    const rate = toDecimal(taxRatePercent, `${label}.taxRatePercent`);
    const lineTax = divRoundHalfUp(discounted * rate.num, pow10(rate.scale) * 100n);

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
