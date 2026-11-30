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

/** An exact rational number num/den with den > 0. */
type Rational = { num: bigint; den: bigint };

const ZERO: Rational = { num: 0n, den: 1n };

/**
 * Converts a finite JS number into an exact rational using its shortest
 * decimal representation (so 0.15 becomes 15/100, not a binary approximation).
 */
function toRational(value: number, label: string): Rational {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${label} must be a finite number`);
  }
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${label} is not a valid number`);
  }
  const [, sign, intPart, fracPart = '', expPart = '0'] = match;
  const digits = BigInt(intPart + fracPart);
  const exp = Number(expPart) - fracPart.length;
  const magnitude: Rational =
    exp >= 0
      ? { num: digits * 10n ** BigInt(exp), den: 1n }
      : { num: digits, den: 10n ** BigInt(-exp) };
  return sign ? { num: -magnitude.num, den: magnitude.den } : magnitude;
}

/** Rounds num/den (den > 0, num >= 0) to the nearest integer, halves go up. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** Converts a dollar amount with at most 2 decimal places into whole cents. */
function dollarsToCents(price: number): bigint {
  const r = toRational(price, 'unitPrice');
  if (r.num < 0n) {
    throw new RangeError('unitPrice must not be negative');
  }
  const scaled = r.num * 100n;
  if (scaled % r.den !== 0n) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return scaled / r.den;
}

/** Parses a percentage. Returns the rational percent value (e.g. 8.25 -> 825/100). */
function parsePercent(value: number, label: string, max: number | null): Rational {
  const r = toRational(value, label);
  if (r.num < 0n) {
    throw new RangeError(`${label} must not be negative`);
  }
  if (max !== null && r.num > BigInt(max) * r.den) {
    throw new RangeError(`${label} must be between 0 and ${max}`);
  }
  return r;
}

function toSafeNumber(value: bigint): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError('invoice amount is out of range');
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discount =
    options.discountPercent === undefined
      ? ZERO
      : parsePercent(options.discountPercent, 'discountPercent', 100);

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError('each line item must be an object');
    }
    const unitCents = dollarsToCents(item.unitPrice);
    if (typeof item.quantity !== 'number' || !Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const lineCents = unitCents * BigInt(item.quantity);

    // Discount is applied to the line first, rounded half up to the cent.
    // discount.num / discount.den is a fraction of 100 percent, hence the * 100n.
    const lineDiscount = roundHalfUp(lineCents * discount.num, discount.den * 100n);
    const taxable = lineCents - lineDiscount;

    // Tax uses this line's own rate, rounded half up to the cent.
    const taxRate =
      item.taxRatePercent === undefined ? ZERO : parsePercent(item.taxRatePercent, 'taxRatePercent', null);
    const lineTax = roundHalfUp(taxable * taxRate.num, taxRate.den * 100n);

    subtotal += lineCents;
    discountTotal += lineDiscount;
    taxTotal += lineTax;
  }

  const total = subtotal - discountTotal + taxTotal;

  return {
    subtotalCents: toSafeNumber(subtotal),
    discountCents: toSafeNumber(discountTotal),
    taxCents: toSafeNumber(taxTotal),
    totalCents: toSafeNumber(total),
  };
}
