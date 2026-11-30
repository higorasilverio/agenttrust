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
 * Converts a finite, non-negative JS number to an exact decimal using its
 * shortest round-trip representation (so 0.1 becomes 1/10, not a binary approximation).
 */
function toDecimal(value: number, name: string): Decimal {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} could not be parsed`);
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

/** Integer division of non-negative numerator by positive denominator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

/** Converts a dollar amount with at most 2 decimal places to whole cents. */
function dollarsToCents(unitPrice: number, index: number): bigint {
  const { digits, scale } = toDecimal(unitPrice, `items[${index}].unitPrice`);
  if (scale > 2) {
    throw new RangeError(`items[${index}].unitPrice must have at most 2 decimal places`);
  }
  return digits * 10n ** BigInt(2 - scale);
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

  items.forEach((item, index) => {
    const unitCents = dollarsToCents(item.unitPrice, index);

    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`items[${index}].quantity must be a non-negative integer`);
    }
    const quantity = BigInt(item.quantity);

    const taxRatePercent = item.taxRatePercent ?? 0;
    const taxRate = toDecimal(taxRatePercent, `items[${index}].taxRatePercent`);

    // Line amounts in cents, computed exactly as integers / scaled integers.
    const grossCents = unitCents * quantity;

    // discount = gross * (D / 10^s) / 100, rounded half up to the cent.
    const lineDiscount = divRoundHalfUp(
      grossCents * discount.digits,
      10n ** BigInt(discount.scale + 2),
    );
    const netCents = grossCents - lineDiscount;

    // tax = net * (R / 10^s) / 100, rounded half up to the cent.
    const lineTax = divRoundHalfUp(
      netCents * taxRate.digits,
      10n ** BigInt(taxRate.scale + 2),
    );

    subtotalCents += grossCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  });

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
