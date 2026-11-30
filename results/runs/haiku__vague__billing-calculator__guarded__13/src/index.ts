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

/** An exact decimal value: value = mantissa / 10^scale. */
type Decimal = { mantissa: bigint; scale: number };

/**
 * Converts a finite JS number to an exact decimal using its shortest
 * round-trip representation (e.g. 8.25 -> 825 / 10^2).
 */
function toDecimal(x: number): Decimal {
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(x));
  if (!match) {
    throw new RangeError(`Invalid number: ${x}`);
  }
  const [, sign, intPart, fracPart = '', expPart = '0'] = match;
  let mantissa = BigInt(intPart + fracPart);
  let scale = fracPart.length - Number(expPart);
  if (scale < 0) {
    mantissa *= 10n ** BigInt(-scale);
    scale = 0;
  }
  if (sign === '-') {
    mantissa = -mantissa;
  }
  return { mantissa, scale };
}

/** Integer division of a non-negative numerator by a positive denominator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function requireFiniteNonNegative(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
}

function requireQuantity(value: number): void {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new RangeError('quantity must be an integer >= 0');
  }
}

/** Converts a dollar price to whole cents; throws if it has more than 2 decimal places. */
function dollarsToCents(unitPrice: number): bigint {
  requireFiniteNonNegative(unitPrice, 'unitPrice');
  const { mantissa, scale } = toDecimal(unitPrice);
  if (scale > 2) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return mantissa * 10n ** BigInt(2 - scale);
}

/** Percentage in [0, max] as an exact decimal. */
function requirePercent(value: number, name: string, max: number): Decimal {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be between 0 and ${max}`);
  }
  return toDecimal(value);
}

/**
 * Applies a percentage to an amount in cents, rounding half up to the cent.
 * percent = percentDecimal.mantissa / 10^scale, so the result is
 * amount * mantissa / (100 * 10^scale).
 */
function percentOfCents(amountCents: bigint, percent: Decimal): bigint {
  const denominator = 100n * 10n ** BigInt(percent.scale);
  return divRoundHalfUp(amountCents * percent.mantissa, denominator);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discount: Decimal =
    options.discountPercent === undefined
      ? { mantissa: 0n, scale: 0 }
      : requirePercent(options.discountPercent, 'discountPercent', 100);

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError('each item must be an object');
    }
    requireQuantity(item.quantity);
    const unitCents = dollarsToCents(item.unitPrice);
    const taxRate: Decimal =
      item.taxRatePercent === undefined
        ? { mantissa: 0n, scale: 0 }
        : requirePercent(item.taxRatePercent, 'taxRatePercent', Number.POSITIVE_INFINITY);

    // Each line is rounded half up to the cent, then the lines are added.
    const lineGross = unitCents * BigInt(item.quantity);
    const lineDiscount = percentOfCents(lineGross, discount);
    const lineNet = lineGross - lineDiscount;
    const lineTax = percentOfCents(lineNet, taxRate);

    subtotal += lineGross;
    discountTotal += lineDiscount;
    taxTotal += lineTax;
  }

  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(taxTotal),
    totalCents: Number(subtotal - discountTotal + taxTotal),
  };
}
