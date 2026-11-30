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

/** An exact decimal value: value = digits / 10^scale, with digits >= 0 and scale >= 0. */
type Decimal = { digits: bigint; scale: number };

/**
 * Converts a finite, non-negative JS number to an exact decimal using its
 * shortest round-trip representation (so 8.25 becomes 825 / 10^2, not a float).
 */
function toDecimal(value: number, name: string): Decimal {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} could not be parsed`);
  }
  const [, intPart, fracPart = '', expPart = '0'] = match;
  let digits = BigInt(intPart + fracPart);
  let scale = fracPart.length - Number(expPart);
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { digits, scale };
}

/** Divides n by d, rounding half up. Requires n >= 0 and d > 0. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

function pow10(exp: number): bigint {
  return 10n ** BigInt(exp);
}

/** Converts a dollar price to whole cents, rejecting sub-cent precision. */
function dollarsToCents(price: Decimal, name: string): bigint {
  if (price.scale <= 2) {
    return price.digits * pow10(2 - price.scale);
  }
  const divisor = pow10(price.scale - 2);
  if (price.digits % divisor !== 0n) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return price.digits / divisor;
}

function assertQuantity(quantity: number, index: number): bigint {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError(`items[${index}].quantity must be a non-negative integer`);
  }
  return BigInt(quantity);
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} is too large to represent exactly`);
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = toDecimal(discountPercent, 'discountPercent');

  let subtotal = 0n;
  let discounts = 0n;
  let taxes = 0n;

  // Indexed loop (not forEach) so sparse holes are visited as undefined and rejected.
  for (let index = 0; index < items.length; index++) {
    const item = items[index] as LineItem | undefined | null;
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }

    const unitCents = dollarsToCents(toDecimal(item.unitPrice, `${label}.unitPrice`), `${label}.unitPrice`);
    const quantity = assertQuantity(item.quantity, index);
    const tax = toDecimal(item.taxRatePercent ?? 0, `${label}.taxRatePercent`);

    // Line subtotal in cents (exact integer).
    const lineSubtotal = unitCents * quantity;

    // Discount is applied to the line before tax, rounded half up per line.
    // discountPercent = discount.digits / 10^discount.scale
    const lineDiscount = divRoundHalfUp(
      lineSubtotal * discount.digits,
      100n * pow10(discount.scale),
    );
    const net = lineSubtotal - lineDiscount;

    // Tax is applied to the discounted line, rounded half up per line.
    // taxRatePercent = tax.digits / 10^tax.scale
    const lineTax = divRoundHalfUp(net * tax.digits, 100n * pow10(tax.scale));

    subtotal += lineSubtotal;
    discounts += lineDiscount;
    taxes += lineTax;
  }

  const total = subtotal - discounts + taxes;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotalCents'),
    discountCents: toSafeNumber(discounts, 'discountCents'),
    taxCents: toSafeNumber(taxes, 'taxCents'),
    totalCents: toSafeNumber(total, 'totalCents'),
  };
}
