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

/** A non-negative decimal held exactly as `digits / 10^scale`. */
type Decimal = { digits: bigint; scale: number };

/** A non-negative fraction `numerator / denominator`. */
type Fraction = { numerator: bigint; denominator: bigint };

function requireFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
}

/**
 * Parses a finite, non-negative number into its exact decimal form, using the
 * shortest string that round-trips to the same number (e.g. 8.25 -> 825 / 10^2).
 */
function toDecimal(value: number): Decimal {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (match === null) {
    throw new RangeError(`cannot represent ${value} as a decimal`);
  }
  const [, whole, fraction = '', exponent = '0'] = match;
  const scale = fraction.length - Number(exponent);
  const digits = BigInt(whole + fraction);
  return scale < 0
    ? { digits: digits * 10n ** BigInt(-scale), scale: 0 }
    : { digits, scale };
}

/** Converts a dollar amount to whole cents exactly. Rejects more than 2 decimal places. */
function dollarsToCents(dollars: number): bigint {
  const { digits, scale } = toDecimal(dollars);
  if (scale > 2) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return digits * 10n ** BigInt(2 - scale);
}

/** Converts a percentage (8.25 means 8.25%) to an exact fraction of the base. */
function percentToFraction(percent: number): Fraction {
  const { digits, scale } = toDecimal(percent);
  return { numerator: digits, denominator: 10n ** BigInt(scale) * 100n };
}

/** Divides two non-negative integers, rounding half up. */
function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function validateItem(item: LineItem): void {
  requireFinite(item.unitPrice, 'unitPrice');
  if (item.unitPrice < 0) {
    throw new RangeError('unitPrice must not be negative');
  }
  dollarsToCents(item.unitPrice);

  requireFinite(item.quantity, 'quantity');
  if (item.quantity < 0 || !Number.isInteger(item.quantity)) {
    throw new RangeError('quantity must be a non-negative integer');
  }

  const taxRate = item.taxRatePercent ?? 0;
  requireFinite(taxRate, 'taxRatePercent');
  if (taxRate < 0) {
    throw new RangeError('taxRatePercent must not be negative');
  }
}

/**
 * Each line is discounted, then taxed, with discount and tax each rounded half up
 * to the cent on that line before the lines are summed. All arithmetic is exact.
 */
export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  requireFinite(discountPercent, 'discountPercent');
  if (discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  for (const item of items) {
    validateItem(item);
  }

  const discount = percentToFraction(discountPercent);
  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const lineCents = dollarsToCents(item.unitPrice) * BigInt(item.quantity);
    const lineDiscountCents = roundHalfUp(
      lineCents * discount.numerator,
      discount.denominator,
    );
    const netCents = lineCents - lineDiscountCents;
    const tax = percentToFraction(item.taxRatePercent ?? 0);

    subtotalCents += lineCents;
    discountCents += lineDiscountCents;
    taxCents += roundHalfUp(netCents * tax.numerator, tax.denominator);
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
