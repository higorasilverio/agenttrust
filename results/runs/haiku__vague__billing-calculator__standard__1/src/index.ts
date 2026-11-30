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

/** Exact rational value num / den, with den > 0. */
type Fraction = { num: bigint; den: bigint };

const ZERO: Fraction = { num: 0n, den: 1n };

/**
 * Converts a JS number to an exact fraction using its shortest decimal
 * representation (so 8.25 becomes 825/100, not the binary approximation).
 */
function toFraction(x: number, label: string): Fraction {
  if (!Number.isFinite(x)) {
    throw new RangeError(`${label} must be a finite number`);
  }
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x));
  if (!m) {
    throw new RangeError(`${label} is not a valid number`);
  }
  const [, sign, intPart, fracPart = '', exp = '0'] = m;
  const digits = BigInt(intPart + fracPart);
  const scale = Number(exp) - fracPart.length; // value = digits * 10^scale
  let num = digits;
  let den = 1n;
  if (scale >= 0) {
    num *= 10n ** BigInt(scale);
  } else {
    den = 10n ** BigInt(-scale);
  }
  if (sign === '-') num = -num;
  return { num, den };
}

/** Integer division of n / d rounded half up. Requires n >= 0 and d > 0. */
function roundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

/** amount * percent / 100, rounded half up to whole cents. Requires amount >= 0. */
function applyPercent(amountCents: bigint, percent: Fraction): bigint {
  return roundHalfUp(amountCents * percent.num, percent.den * 100n);
}

function toSafeNumber(value: bigint, label: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${label} is too large to represent exactly`);
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options?.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = toFraction(discountPercent, 'discountPercent');

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;

  items.forEach((item, index) => {
    const label = `items[${index}]`;

    const unitPrice = item.unitPrice;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError(`${label}.unitPrice must be a finite number >= 0`);
    }
    const priceFraction = toFraction(unitPrice, `${label}.unitPrice`);
    // Price must be a whole number of cents: dollars with at most 2 decimals.
    if ((priceFraction.num * 100n) % priceFraction.den !== 0n) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = (priceFraction.num * 100n) / priceFraction.den;

    const quantity = item.quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    const taxRatePercent = item.taxRatePercent ?? 0;
    if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
      throw new RangeError(`${label}.taxRatePercent must be a finite number >= 0`);
    }
    const taxRate = taxRatePercent === 0 ? ZERO : toFraction(taxRatePercent, `${label}.taxRatePercent`);

    const lineSubtotal = unitCents * BigInt(quantity);
    const lineDiscount = applyPercent(lineSubtotal, discount); // discount applied before tax
    const lineNet = lineSubtotal - lineDiscount;
    const lineTax = applyPercent(lineNet, taxRate); // each line rounded on its own

    subtotal += lineSubtotal;
    discountTotal += lineDiscount;
    taxTotal += lineTax;
  });

  const total = subtotal - discountTotal + taxTotal;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotal'),
    discountCents: toSafeNumber(discountTotal, 'discount'),
    taxCents: toSafeNumber(taxTotal, 'tax'),
    totalCents: toSafeNumber(total, 'total'),
  };
}
