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

/** An exact decimal: value = digits / 10^scale, with digits >= 0. */
type Decimal = { digits: bigint; scale: number };

/**
 * Converts a finite, non-negative JS number to an exact decimal using its
 * shortest round-trip representation (what the user typed), e.g. 8.25 -> 825 / 10^2.
 */
function toDecimal(value: number, name: string): Decimal {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const text = String(value);
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(text);
  if (!match) {
    throw new RangeError(`${name} has an unsupported format: ${text}`);
  }
  const intPart = match[1];
  const fracPart = match[2] ?? '';
  const exp = match[3] ? Number(match[3]) : 0;
  let digits = BigInt(intPart + fracPart);
  let scale = fracPart.length - exp;
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { digits, scale };
}

/** Rounds N / D to the nearest integer, halves going up. N >= 0, D > 0. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

/**
 * Converts an exact cent amount to a JS number. Throws instead of rounding
 * when the value cannot be represented exactly.
 */
function toSafeCents(value: bigint, name: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < -BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(`${name} is too large to represent exactly in cents`);
  }
  return Number(value);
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

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`${label} must be an object`);
    }
    const quantity = item.quantity;
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    const price = toDecimal(item.unitPrice, `${label}.unitPrice`);
    if (price.scale > 2) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    // Price in whole cents: digits / 10^scale dollars = digits * 10^(2 - scale) cents.
    const unitCents = price.digits * 10n ** BigInt(2 - price.scale);

    const taxRate = toDecimal(item.taxRatePercent ?? 0, `${label}.taxRatePercent`);

    // Line subtotal is exact: whole cents times an integer quantity.
    const lineCents = unitCents * BigInt(quantity);

    // Discount on the line, rounded half up to the cent.
    // lineCents * (discount.digits / 10^discount.scale) / 100
    const lineDiscount = divRoundHalfUp(
      lineCents * discount.digits,
      100n * 10n ** BigInt(discount.scale),
    );
    const taxableCents = lineCents - lineDiscount;

    // Tax on the discounted line, rounded half up to the cent.
    const lineTax = divRoundHalfUp(
      taxableCents * taxRate.digits,
      100n * 10n ** BigInt(taxRate.scale),
    );

    // Check each line as it goes so an oversized amount fails loudly.
    toSafeCents(lineCents, `${label} subtotal`);
    toSafeCents(lineTax, `${label} tax`);
    toSafeCents(lineDiscount, `${label} discount`);

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  return {
    subtotalCents: toSafeCents(subtotalCents, 'subtotal'),
    discountCents: toSafeCents(discountCents, 'discount'),
    taxCents: toSafeCents(taxCents, 'tax'),
    totalCents: toSafeCents(subtotalCents - discountCents + taxCents, 'total'),
  };
}
