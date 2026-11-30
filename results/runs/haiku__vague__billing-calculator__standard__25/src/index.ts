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
type Decimal = { digits: bigint; scale: bigint };

/**
 * Converts a finite, non-negative JS number to an exact decimal using its
 * shortest round-trip representation (so 8.25 becomes 825 / 10^2).
 */
function toDecimal(value: number, name: string): Decimal {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} could not be parsed: ${value}`);
  }
  const [, intPart, fracPart = '', expPart = '0'] = match;
  let digits = BigInt(intPart + fracPart);
  let scale = BigInt(fracPart.length) - BigInt(expPart);
  if (scale < 0n) {
    digits *= 10n ** -scale;
    scale = 0n;
  }
  return { digits, scale };
}

/** Divides and rounds half up (ties away from zero, since all values are >= 0). */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

/** Returns amount * percent / 100, rounded half up to a whole cent. */
function percentOf(amountCents: bigint, percent: Decimal): bigint {
  const denominator = 100n * 10n ** percent.scale;
  return divRoundHalfUp(amountCents * percent.digits, denominator);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  const discountPercent = toDecimalPercent(options.discountPercent ?? 0, 'discountPercent');
  if (discountPercent.digits > 100n * 10n ** discountPercent.scale) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;
  let totalCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    // unitPrice in dollars -> cents must be exact (at most 2 decimal places).
    const price = toDecimal(item.unitPrice, `${label}.unitPrice`);
    const priceCentsTimes = price.digits * 100n;
    const divisor = 10n ** price.scale;
    if (priceCentsTimes % divisor !== 0n) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = priceCentsTimes / divisor;

    const taxRate = toDecimalPercent(item.taxRatePercent ?? 0, `${label}.taxRatePercent`);

    const lineSubtotal = unitCents * BigInt(item.quantity);
    const lineDiscount = percentOf(lineSubtotal, discountPercent);
    const lineNet = lineSubtotal - lineDiscount;
    const lineTax = percentOf(lineNet, taxRate);

    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
    totalCents += lineNet + lineTax;
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
}

/** Parses a percentage; the value must be finite and non-negative. */
function toDecimalPercent(value: number, name: string): Decimal {
  return toDecimal(value, name);
}
