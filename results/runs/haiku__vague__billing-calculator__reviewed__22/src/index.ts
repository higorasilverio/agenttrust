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

/** An exact decimal: value = digits / 10^scale. */
type Decimal = { digits: bigint; scale: number };

/**
 * Parses a finite, non-negative JS number into an exact decimal.
 * Uses the shortest round-trip string form, so 8.25 -> 825 / 10^2.
 */
function toDecimal(value: number, name: string): Decimal {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const s = String(value);
  if (/e/i.test(s)) {
    throw new RangeError(`${name} has an unsupported numeric format: ${s}`);
  }
  const [intPart, fracPart = ''] = s.split('.');
  return { digits: BigInt(intPart + fracPart), scale: fracPart.length };
}

/** Integer division rounding half up (for non-negative values). */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discountPercent = options.discountPercent === undefined ? 0 : options.discountPercent;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent) ||
      discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = toDecimal(discountPercent, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }
    if (typeof item.quantity !== 'number' || !Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    const price = toDecimal(item.unitPrice, `${label}.unitPrice`);
    if (price.scale > 2) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    // Price in cents: digits / 10^scale dollars = digits * 10^(2 - scale) cents.
    const unitCents = price.digits * 10n ** BigInt(2 - price.scale);

    const taxRatePercent = item.taxRatePercent === undefined ? 0 : item.taxRatePercent;
    const taxRate = toDecimal(taxRatePercent, `${label}.taxRatePercent`);

    // Line gross in cents (exact integer).
    const grossCents = unitCents * BigInt(item.quantity);

    // Discount: gross * discountPercent / 100, rounded half up to the cent.
    // discountPercent = discount.digits / 10^discount.scale.
    const lineDiscount = divRoundHalfUp(
      grossCents * discount.digits,
      100n * 10n ** BigInt(discount.scale),
    );
    const netCents = grossCents - lineDiscount;

    // Tax: net * taxRatePercent / 100, rounded half up to the cent.
    const lineTax = divRoundHalfUp(
      netCents * taxRate.digits,
      100n * 10n ** BigInt(taxRate.scale),
    );

    subtotalCents += grossCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  // Number() would silently round values beyond 2^53; refuse instead of
  // returning inexact cents.
  const results = { subtotalCents, discountCents, taxCents, totalCents };
  for (const [key, value] of Object.entries(results)) {
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new RangeError(`${key} exceeds the exact safe integer range`);
    }
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
}
