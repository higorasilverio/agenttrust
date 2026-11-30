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

/** An exact rational number num/den, with den > 0. */
type Fraction = { num: bigint; den: bigint };

/**
 * Converts a finite, non-negative decimal number to an exact fraction using its
 * shortest decimal representation (so 8.25 becomes 825/100, not a binary approximation).
 */
function toFraction(value: number, label: string): Fraction {
  const text = String(value);
  if (/e/i.test(text)) {
    throw new RangeError(`${label} has an unsupported magnitude or precision: ${value}`);
  }
  const [whole, frac = ''] = text.split('.');
  return { num: BigInt(whole + frac), den: 10n ** BigInt(frac.length) };
}

/** Rounds a non-negative fraction to the nearest integer, halves going up. */
function roundHalfUp({ num, den }: Fraction): bigint {
  return (2n * num + den) / (2n * den);
}

function assertNonNegativeNumber(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite number >= 0, got ${String(value)}`);
  }
}

/** Returns the exact cents for one line: unitPrice * quantity, with no rounding needed. */
function lineSubtotalCents(item: LineItem, label: string): bigint {
  assertNonNegativeNumber(item.unitPrice, `${label}.unitPrice`);
  const { quantity } = item;
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
    throw new RangeError(`${label}.quantity must be an integer >= 0, got ${String(quantity)}`);
  }

  const price = toFraction(item.unitPrice, `${label}.unitPrice`);
  const scaled = price.num * 100n; // price in cents, as a fraction over price.den
  if (scaled % price.den !== 0n) {
    throw new RangeError(`${label}.unitPrice must have at most 2 decimal places, got ${item.unitPrice}`);
  }
  return (scaled / price.den) * BigInt(quantity);
}

function toSafeNumber(value: bigint, label: string): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) {
    throw new RangeError(`${label} is too large to represent exactly`);
  }
  return result;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  assertNonNegativeNumber(discountPercent, 'discountPercent');
  if (discountPercent > 100) {
    throw new RangeError(`discountPercent must be at most 100, got ${discountPercent}`);
  }
  const discountRate = toFraction(discountPercent, 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  items.forEach((item, index) => {
    const label = `items[${index}]`;
    const lineSubtotal = lineSubtotalCents(item, label);

    // Each line: discount first (rounded half up per line), then tax on the discounted amount.
    const lineDiscount = roundHalfUp({
      num: lineSubtotal * discountRate.num,
      den: discountRate.den * 100n,
    });
    const net = lineSubtotal - lineDiscount;

    const taxRatePercent = item.taxRatePercent ?? 0;
    assertNonNegativeNumber(taxRatePercent, `${label}.taxRatePercent`);
    const taxRate = toFraction(taxRatePercent, `${label}.taxRatePercent`);
    const lineTax = roundHalfUp({
      num: net * taxRate.num,
      den: taxRate.den * 100n,
    });

    subtotal += lineSubtotal;
    discount += lineDiscount;
    tax += lineTax;
  });

  const total = subtotal - discount + tax;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotalCents'),
    discountCents: toSafeNumber(discount, 'discountCents'),
    taxCents: toSafeNumber(tax, 'taxCents'),
    totalCents: toSafeNumber(total, 'totalCents'),
  };
}
