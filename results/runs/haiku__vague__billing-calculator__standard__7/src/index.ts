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

/** An exact decimal: value = n / 10^scale, with scale >= 0. */
type Decimal = { n: bigint; scale: number };

/**
 * Converts a finite JS number to an exact decimal using its shortest
 * round-trip representation (so 8.25 becomes 825 / 10^2, not a binary approximation).
 */
function toDecimal(x: number, name: string): Decimal {
  if (typeof x !== 'number' || !Number.isFinite(x)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x));
  if (!m) throw new RangeError(`${name} is not representable as a decimal`);
  const [, sign, intPart, frac = '', exp = '0'] = m;
  let scale = frac.length - Number(exp);
  let digits = BigInt(intPart + frac);
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { n: sign === '-' ? -digits : digits, scale };
}

/** Integer division of non-negative num/den, rounding halves up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** value (a decimal) times a whole-number base, divided by 100 (percent), rounded half up. */
function percentOf(base: bigint, percent: Decimal): bigint {
  return divRoundHalfUp(base * percent.n, 10n ** BigInt(percent.scale) * 100n);
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new RangeError(`${name} is out of safe integer range`);
  return n;
}

function parsePercent(value: number | undefined, name: string, min: number, max: number, fallback: number): Decimal {
  const v = value === undefined ? fallback : value;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
    throw new RangeError(`${name} must be a number between ${min} and ${max}`);
  }
  return toDecimal(v, name);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  const discountRate = parsePercent(options.discountPercent, 'discountPercent', 0, 100, 0);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  items.forEach((item, i) => {
    const label = `items[${i}]`;
    if (item === null || typeof item !== 'object') throw new RangeError(`${label} must be an object`);

    // unitPrice: non-negative dollars with at most 2 decimal places -> whole cents.
    if (typeof item.unitPrice !== 'number' || !Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError(`${label}.unitPrice must be a non-negative finite number`);
    }
    const price = toDecimal(item.unitPrice, `${label}.unitPrice`);
    if (price.scale > 2) throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    const unitCents = price.n * 10n ** BigInt(2 - price.scale);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const lineGross = unitCents * BigInt(item.quantity);

    const taxRate = parsePercent(item.taxRatePercent, `${label}.taxRatePercent`, 0, Infinity, 0);

    const lineDiscount = percentOf(lineGross, discountRate); // discount applied before tax
    const lineNet = lineGross - lineDiscount;
    const lineTax = percentOf(lineNet, taxRate);

    subtotal += lineGross;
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
