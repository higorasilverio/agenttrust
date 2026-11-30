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
 * Converts a finite number to an exact decimal using its shortest
 * round-trip representation (so 8.25 becomes 825 / 10^2, not a binary float).
 */
function toDecimal(value: number, name: string): Decimal {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!m) {
    throw new RangeError(`${name} could not be parsed`);
  }
  const [, sign, intPart, frac = '', exp = '0'] = m;
  let digits = intPart + frac;
  let scale = frac.length - Number(exp);
  if (scale < 0) {
    digits += '0'.repeat(-scale);
    scale = 0;
  }
  const n = BigInt(digits) * (sign === '-' ? -1n : 1n);
  return { n, scale };
}

/** Integer division of non-negative numbers, rounding half up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} is too large to represent exactly`);
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  const discount = toDecimal(discountPercent, 'discountPercent');
  if (discount.n < 0n || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  // discountPercent = discount.n / 10^discount.scale
  const discountDen = 100n * 10n ** BigInt(discount.scale);

  let subtotal = 0n;
  let totalDiscount = 0n;
  let totalTax = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`${label} must be an object`);
    }

    // Unit price: dollars with at most 2 decimals -> exact whole cents.
    const price = toDecimal(item.unitPrice, `${label}.unitPrice`);
    if (price.n < 0n) {
      throw new RangeError(`${label}.unitPrice must not be negative`);
    }
    if (price.scale > 2) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = price.n * 10n ** BigInt(2 - price.scale);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const lineCents = unitCents * BigInt(item.quantity);

    const taxRatePercent = item.taxRatePercent ?? 0;
    const rate = toDecimal(taxRatePercent, `${label}.taxRatePercent`);
    if (rate.n < 0n) {
      throw new RangeError(`${label}.taxRatePercent must not be negative`);
    }

    // Discount is applied per line, rounded half up to the cent.
    const lineDiscount = divRoundHalfUp(lineCents * discount.n, discountDen);
    const discounted = lineCents - lineDiscount;

    // Tax is applied to the discounted line, rounded half up to the cent.
    const lineTax = divRoundHalfUp(discounted * rate.n, 100n * 10n ** BigInt(rate.scale));

    subtotal += lineCents;
    totalDiscount += lineDiscount;
    totalTax += lineTax;
  }

  const total = subtotal - totalDiscount + totalTax;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotalCents'),
    discountCents: toSafeNumber(totalDiscount, 'discountCents'),
    taxCents: toSafeNumber(totalTax, 'taxCents'),
    totalCents: toSafeNumber(total, 'totalCents'),
  };
}
