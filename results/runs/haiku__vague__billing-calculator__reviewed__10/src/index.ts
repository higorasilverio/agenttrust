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

/** Exact non-negative rational number. */
type Rational = { num: bigint; den: bigint };

/**
 * Converts a finite, non-negative JS number into an exact rational using its
 * shortest round-trip decimal representation (so 8.25 becomes 825/100, not a
 * binary approximation).
 */
function toRational(value: number): Rational {
  const text = String(value);
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(text);
  if (!match) {
    throw new RangeError(`Cannot represent ${value} exactly`);
  }
  const fraction = match[2] ?? '';
  const exponent = Number(match[3] ?? 0) - fraction.length;
  let num = BigInt(match[1] + fraction);
  let den = 1n;
  if (exponent >= 0) {
    num *= 10n ** BigInt(exponent);
  } else {
    den = 10n ** BigInt(-exponent);
  }
  return { num, den };
}

/** Rounds num/den (both non-negative, den > 0) to an integer, half up. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function requireFiniteNonNegative(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} is out of range`);
  }
  return n;
}

/**
 * Calculates an invoice in whole cents.
 *
 * Per line, in order: gross (unitPrice * quantity) is rounded half up to the
 * cent; the invoice discount is rounded half up and subtracted; tax is rounded
 * half up on the discounted amount. Line results are then summed.
 *
 * @throws {RangeError} on invalid input.
 */
export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (
    typeof discountPercent !== 'number' ||
    !Number.isFinite(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > 100
  ) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = toRational(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`items[${index}] must be an object`);
    }
    const { unitPrice, quantity } = item;
    const taxRatePercent = item.taxRatePercent ?? 0;

    requireFiniteNonNegative(unitPrice, `items[${index}].unitPrice`);
    requireFiniteNonNegative(quantity, `items[${index}].quantity`);
    requireFiniteNonNegative(taxRatePercent, `items[${index}].taxRatePercent`);

    // unitPrice in cents must be an exact integer (at most 2 decimal places).
    const priceDollars = toRational(unitPrice);
    const priceCentsScaled = priceDollars.num * 100n;
    if (priceCentsScaled % priceDollars.den !== 0n) {
      throw new RangeError(`items[${index}].unitPrice must have at most 2 decimal places`);
    }
    const unitPriceCents = priceCentsScaled / priceDollars.den;

    const qty = toRational(quantity);
    const lineSubtotal = roundHalfUp(unitPriceCents * qty.num, qty.den);

    const lineDiscount = roundHalfUp(lineSubtotal * discount.num, 100n * discount.den);
    const discounted = lineSubtotal - lineDiscount;

    const tax = toRational(taxRatePercent);
    const lineTax = roundHalfUp(discounted * tax.num, 100n * tax.den);

    subtotalCents += lineSubtotal;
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
