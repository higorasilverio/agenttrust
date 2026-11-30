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

/**
 * Converts a non-negative finite number into an exact decimal.
 * Uses the shortest round-trip representation (String(x)), so 8.25 becomes
 * exactly 825 / 10^2 rather than a binary approximation.
 */
function toDecimal(x: unknown, name: string): Decimal {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(x));
  if (!m) {
    throw new RangeError(`${name} could not be parsed`);
  }
  const frac = m[2] ?? '';
  const exp = m[3] !== undefined ? Number(m[3]) : 0;
  let digits = m[1] + frac;
  let scale = frac.length - exp;
  if (scale < 0) {
    digits += '0'.repeat(-scale);
    scale = 0;
  }
  return { n: BigInt(digits), scale };
}

/** Integer division of non-negative values, rounding half up. */
function roundHalfUpDiv(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

const TEN = 10n;

/**
 * Computes `amount * pct / 100` rounded half up, where `pct` is an exact decimal.
 * `amount` is in cents and the result is in cents.
 */
function percentOf(amountCents: bigint, pct: Decimal): bigint {
  const den = 100n * TEN ** BigInt(pct.scale);
  return roundHalfUpDiv(amountCents * pct.n, den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = toDecimal(options.discountPercent ?? 0, 'discountPercent');
  if (discountPercent.n > 100n * TEN ** BigInt(discountPercent.scale)) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  // Validate and convert every line to integer cents before doing any math.
  const lines = items.map((item, i) => {
    const price = toDecimal(item.unitPrice, `items[${i}].unitPrice`);
    if ((price.n * 100n) % TEN ** BigInt(price.scale) !== 0n) {
      throw new RangeError(`items[${i}].unitPrice must have at most 2 decimal places`);
    }
    const unitPriceCents = (price.n * 100n) / TEN ** BigInt(price.scale);

    if (typeof item.quantity !== 'number' || !Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`items[${i}].quantity must be a non-negative integer`);
    }

    const taxRate = toDecimal(item.taxRatePercent ?? 0, `items[${i}].taxRatePercent`);

    return {
      subtotal: unitPriceCents * BigInt(item.quantity),
      taxRate,
    };
  });

  // Each line: discount first, then tax on the discounted amount.
  // Each line is rounded half up to the cent, then the lines are summed.
  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const line of lines) {
    const lineDiscount = percentOf(line.subtotal, discountPercent);
    const discounted = line.subtotal - lineDiscount;
    const lineTax = percentOf(discounted, line.taxRate);

    subtotal += line.subtotal;
    discount += lineDiscount;
    tax += lineTax;
  }

  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
}
