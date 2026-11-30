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

/** An exact decimal value: value = n / 10^scale. */
type Decimal = { n: bigint; scale: number };

const MAX_SCALE = 10;
const EPSILON = 1e-7;

/**
 * Converts a JS number to an exact decimal, using the fewest decimal places
 * (up to MAX_SCALE). Throws RangeError if the number needs more places than
 * that, so that no precision is silently lost.
 */
function toDecimal(value: number, name: string, maxScale = MAX_SCALE): Decimal {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  for (let scale = 0; scale <= maxScale; scale++) {
    const scaled = value * 10 ** scale;
    const rounded = Math.round(scaled);
    if (Math.abs(scaled - rounded) < EPSILON) {
      return { n: BigInt(rounded), scale };
    }
  }
  throw new RangeError(`${name} has more than ${maxScale} decimal places`);
}

/** Integer division rounding half up (away from zero for non-negative inputs). */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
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
    const unitPrice = item.unitPrice;
    const quantity = item.quantity;
    const taxRatePercent = item.taxRatePercent ?? 0;

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError(`${label}.unitPrice must be a non-negative number`);
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
      throw new RangeError(`${label}.taxRatePercent must be a non-negative number`);
    }

    // Prices are in dollars with at most 2 decimals, so unit price in cents is exact.
    const unitCents = toDecimal(unitPrice * 100, `${label}.unitPrice`, 0).n;
    const lineGross = unitCents * BigInt(quantity);

    // Discount applied to the line, rounded half up to the cent.
    // discount = gross * discountPercent / 100
    const lineDiscount = divRoundHalfUp(
      lineGross * discount.n,
      100n * 10n ** BigInt(discount.scale),
    );
    const lineNet = lineGross - lineDiscount;

    // Tax on the discounted line, rounded half up to the cent.
    // tax = net * taxRatePercent / 100
    const taxRate = toDecimal(taxRatePercent, `${label}.taxRatePercent`);
    const lineTax = divRoundHalfUp(
      lineNet * taxRate.n,
      100n * 10n ** BigInt(taxRate.scale),
    );

    subtotalCents += lineGross;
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
