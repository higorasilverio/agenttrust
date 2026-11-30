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

/** A non-negative decimal as an exact integer `digits` divided by 10^scale. */
type Decimal = { digits: bigint; scale: number };

/**
 * Converts a finite, non-negative JS number to an exact decimal using its
 * shortest round-trip representation (e.g. 8.25 -> 825 / 10^2).
 */
function toDecimal(n: number): Decimal {
  const [mantissa, exponentPart] = String(n).split('e');
  const exponent = exponentPart === undefined ? 0 : Number.parseInt(exponentPart, 10);
  const [intPart, fracPart = ''] = mantissa.split('.');
  let digits = BigInt(intPart + fracPart);
  let scale = fracPart.length - exponent;
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { digits, scale };
}

/** Integer division of num / den (both non-negative, den > 0), rounding half up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function requireFiniteNonNegative(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0 (got ${value})`);
  }
}

/** Parses a dollar amount into integer cents, requiring at most 2 decimal places. */
function dollarsToCents(unitPrice: number): bigint {
  requireFiniteNonNegative(unitPrice, 'unitPrice');
  const { digits, scale } = toDecimal(unitPrice);
  if (scale <= 2) {
    return digits * 10n ** BigInt(2 - scale);
  }
  const divisor = 10n ** BigInt(scale - 2);
  if (digits % divisor !== 0n) {
    throw new RangeError(`unitPrice must have at most 2 decimal places (got ${unitPrice})`);
  }
  return digits / divisor;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be between 0 and 100 (got ${discountPercent})`);
  }
  const discount = toDecimal(discountPercent);
  // A percentage p = digits / 10^scale / 100, so a fraction of x is x * digits / (10^scale * 100).
  const discountDen = 10n ** BigInt(discount.scale) * 100n;

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const quantity = item.quantity;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError(`quantity must be an integer >= 0 (got ${quantity})`);
    }
    const taxRatePercent = item.taxRatePercent ?? 0;
    requireFiniteNonNegative(taxRatePercent, 'taxRatePercent');

    const lineSubtotal = dollarsToCents(item.unitPrice) * BigInt(quantity);
    const lineDiscount = divRoundHalfUp(lineSubtotal * discount.digits, discountDen);
    const lineNet = lineSubtotal - lineDiscount;

    const tax = toDecimal(taxRatePercent);
    const lineTax = divRoundHalfUp(lineNet * tax.digits, 10n ** BigInt(tax.scale) * 100n);

    subtotalCents += lineSubtotal;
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
