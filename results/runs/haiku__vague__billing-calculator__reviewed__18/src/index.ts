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

/** An exact decimal value: `n / 10^scale`. */
type Decimal = { n: bigint; scale: number };

const TEN = 10n;
const HUNDRED = 100n;

/**
 * Converts a finite, non-negative JS number into an exact decimal using its
 * shortest round-trip representation (so 19.99 becomes 1999 / 10^2, not the
 * binary approximation).
 */
function toDecimal(value: number, name: string): Decimal {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} has an unsupported numeric form`);
  }
  const [, intPart, fracPart = '', expPart = '0'] = match;
  let n = BigInt(intPart + fracPart);
  let scale = fracPart.length - Number(expPart);
  if (scale < 0) {
    n *= TEN ** BigInt(-scale);
    scale = 0;
  }
  return { n, scale };
}

/** Integer division rounding halves up. Requires num >= 0 and den > 0. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function validatePercent(value: number, name: string, max: number): Decimal {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be between 0 and ${max}`);
  }
  return toDecimal(value, name);
}

/**
 * Computes an invoice in whole cents. Every amount is computed with exact
 * BigInt arithmetic. Per line, the discount is rounded half up to the cent,
 * then tax is computed on the discounted line and also rounded half up.
 * Line amounts are then summed.
 */
export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discount = validatePercent(options.discountPercent ?? 0, 'discountPercent', 100);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`items[${index}] must be an object`);
    }

    const price = toDecimal(item.unitPrice, `items[${index}].unitPrice`);
    const priceInCents = price.n * HUNDRED;
    const priceDivisor = TEN ** BigInt(price.scale);
    if (priceInCents % priceDivisor !== 0n) {
      throw new RangeError(`items[${index}].unitPrice must have at most 2 decimal places`);
    }
    const unitCents = priceInCents / priceDivisor;

    if (typeof item.quantity !== 'number' || !Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`items[${index}].quantity must be a non-negative integer`);
    }
    const lineCents = unitCents * BigInt(item.quantity);

    const lineDiscount = divRoundHalfUp(lineCents * discount.n, HUNDRED * TEN ** BigInt(discount.scale));
    const discountedCents = lineCents - lineDiscount;

    const taxRate = validatePercent(item.taxRatePercent ?? 0, `items[${index}].taxRatePercent`, Infinity);
    const lineTax = divRoundHalfUp(discountedCents * taxRate.n, HUNDRED * TEN ** BigInt(taxRate.scale));

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;
  return {
    subtotalCents: toSafeCents(subtotalCents, 'subtotalCents'),
    discountCents: toSafeCents(discountCents, 'discountCents'),
    taxCents: toSafeCents(taxCents, 'taxCents'),
    totalCents: toSafeCents(totalCents, 'totalCents'),
  };
}

/** Converts to a JS number, refusing values that would lose precision. */
function toSafeCents(value: bigint, name: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`${name} cannot be represented exactly as a number`);
  }
  return Number(value);
}
