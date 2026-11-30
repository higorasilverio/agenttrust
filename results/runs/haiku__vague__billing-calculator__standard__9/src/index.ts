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

/** An exact decimal: value = n / 10^scale. */
type Decimal = { n: bigint; scale: number };

/**
 * Parses a non-negative finite number into an exact decimal using its
 * shortest round-trip representation (so 8.25 becomes 825 / 10^2).
 */
function toDecimal(x: number, name: string): Decimal {
  if (!Number.isFinite(x) || x < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x));
  if (!m) {
    throw new RangeError(`${name} could not be parsed`);
  }
  const frac = m[2] ?? '';
  const exp = m[3] ? parseInt(m[3], 10) : 0;
  let n = BigInt(m[1] + frac);
  let scale = frac.length - exp;
  if (scale < 0) {
    n *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { n, scale };
}

/** Converts a dollar amount to exact integer cents; throws if it has more than 2 decimals. */
function dollarsToCents(unitPrice: number, name: string): bigint {
  const d = toDecimal(unitPrice, name);
  const scaled = d.n * 100n;
  const div = 10n ** BigInt(d.scale);
  if (scaled % div !== 0n) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return scaled / div;
}

/**
 * Computes cents * pct / 100 (pct is a percentage) rounded half up to the
 * nearest cent. All arithmetic is exact using BigInt. Inputs are non-negative.
 */
function percentOfCentsRoundHalfUp(cents: bigint, pct: Decimal): bigint {
  const num = cents * pct.n;
  const den = (10n ** BigInt(pct.scale)) * 100n;
  return (2n * num + den) / (2n * den);
}

function assertSafe(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} is out of range`);
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent)
      || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountRate = toDecimal(discountPercent, 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  items.forEach((item, i) => {
    const label = `items[${i}]`;
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`${label} must be an object`);
    }
    const { unitPrice, quantity } = item;
    const taxRatePercent = item.taxRatePercent ?? 0;

    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    if (typeof unitPrice !== 'number') {
      throw new RangeError(`${label}.unitPrice must be a number`);
    }
    if (typeof taxRatePercent !== 'number') {
      throw new RangeError(`${label}.taxRatePercent must be a number`);
    }

    const unitCents = dollarsToCents(unitPrice, `${label}.unitPrice`);
    const taxRate = toDecimal(taxRatePercent, `${label}.taxRatePercent`);

    const lineSubtotal = unitCents * BigInt(quantity);
    const lineDiscount = percentOfCentsRoundHalfUp(lineSubtotal, discountRate);
    const taxable = lineSubtotal - lineDiscount;
    const lineTax = percentOfCentsRoundHalfUp(taxable, taxRate);

    subtotal += lineSubtotal;
    discount += lineDiscount;
    tax += lineTax;
  });

  const total = subtotal - discount + tax;

  return {
    subtotalCents: assertSafe(subtotal, 'subtotal'),
    discountCents: assertSafe(discount, 'discount'),
    taxCents: assertSafe(tax, 'tax'),
    totalCents: assertSafe(total, 'total'),
  };
}
