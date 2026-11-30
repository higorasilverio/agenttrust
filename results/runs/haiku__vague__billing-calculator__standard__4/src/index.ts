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

/** An exact decimal: value = digits / 10^scale, with digits >= 0 and scale >= 0. */
type Decimal = { digits: bigint; scale: number };

/**
 * Converts a finite, non-negative JS number into an exact decimal using its
 * shortest round-trip representation (so 8.25 becomes 825 / 10^2, not a binary
 * approximation).
 */
function toDecimal(value: number, name: string): Decimal {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} is not a valid number`);
  }
  const intPart = match[1];
  const fracPart = match[2] ?? '';
  const exponent = match[3] ? Number(match[3]) : 0;
  let digits = BigInt(intPart + fracPart);
  let scale = fracPart.length - exponent;
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { digits, scale };
}

/** Integer division rounding half up (away from zero for non-negative values). */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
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
  // discount fraction = discount.digits / (100 * 10^discount.scale)
  const discountDenominator = 100n * 10n ** BigInt(discount.scale);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const { unitPrice, quantity } = item;
    const taxRatePercent = item.taxRatePercent ?? 0;

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a finite, non-negative number');
    }
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
      throw new RangeError('taxRatePercent must be a finite, non-negative number');
    }

    // Price in exact cents: unitPrice = digits / 10^scale dollars.
    // Must be a whole number of cents, so scale must be <= 2 once trailing
    // zeros are considered.
    const price = toDecimal(unitPrice, 'unitPrice');
    const priceScaledToCents = price.digits * 100n;
    const divisor = 10n ** BigInt(price.scale);
    if (priceScaledToCents % divisor !== 0n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    const unitCents = priceScaledToCents / divisor;

    const grossCents = unitCents * BigInt(quantity);

    // Line discount, rounded half up to the cent.
    const lineDiscount = divRoundHalfUp(grossCents * discount.digits, discountDenominator);
    const netCents = grossCents - lineDiscount;

    // Line tax on the discounted amount, rounded half up to the cent.
    const rate = toDecimal(taxRatePercent, 'taxRatePercent');
    const taxDenominator = 100n * 10n ** BigInt(rate.scale);
    const lineTax = divRoundHalfUp(netCents * rate.digits, taxDenominator);

    subtotalCents += grossCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  return {
    subtotalCents: toSafeNumber(subtotalCents, 'subtotalCents'),
    discountCents: toSafeNumber(discountCents, 'discountCents'),
    taxCents: toSafeNumber(taxCents, 'taxCents'),
    totalCents: toSafeNumber(totalCents, 'totalCents'),
  };
}
