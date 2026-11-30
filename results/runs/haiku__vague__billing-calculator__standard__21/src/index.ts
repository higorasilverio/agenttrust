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

/** An exact decimal: value = n / 10^exp, with exp >= 0 and no trailing zeros in n. */
type Decimal = { n: bigint; exp: number };

/**
 * Converts a finite JS number to an exact decimal using its shortest
 * round-trip representation (so 8.25 becomes 825 / 10^2, not a float).
 */
function toDecimal(x: number): Decimal {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(x));
  if (!m) {
    throw new RangeError(`Cannot represent ${x} as a decimal`);
  }
  const sign = m[1] === '-' ? -1n : 1n;
  const frac = m[3] ?? '';
  let digits = m[2] + frac;
  let exp = frac.length - Number(m[4] ?? 0);
  if (exp < 0) {
    digits += '0'.repeat(-exp);
    exp = 0;
  }
  while (exp > 0 && digits.endsWith('0')) {
    digits = digits.slice(0, -1);
    exp -= 1;
  }
  return { n: sign * BigInt(digits), exp };
}

/** Divides num by den, rounding half up (ties go away from zero). Requires num >= 0 and den > 0. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function requireFinite(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
}

/** Validates a percentage in [0, 100] and returns it as an exact decimal. */
function percentInRange(value: number, name: string): Decimal {
  requireFinite(value, name);
  if (value < 0 || value > 100) {
    throw new RangeError(`${name} must be between 0 and 100`);
  }
  return toDecimal(value);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discount = percentInRange(options.discountPercent ?? 0, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }

    requireFinite(item.unitPrice, `${label}.unitPrice`);
    if (item.unitPrice < 0) {
      throw new RangeError(`${label}.unitPrice must not be negative`);
    }
    const price = toDecimal(item.unitPrice);
    if (price.exp > 2) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    // price.n / 10^price.exp dollars == (price.n * 10^(2 - exp)) cents
    const unitCents = price.n * 10n ** BigInt(2 - price.exp);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    const taxRate = item.taxRatePercent ?? 0;
    requireFinite(taxRate, `${label}.taxRatePercent`);
    if (taxRate < 0) {
      throw new RangeError(`${label}.taxRatePercent must not be negative`);
    }
    const tax = toDecimal(taxRate);

    // All amounts are exact rationals with denominator 100 * 10^exp.
    const grossCents = unitCents * BigInt(item.quantity);
    const lineDiscountCents = divRoundHalfUp(
      grossCents * discount.n,
      100n * 10n ** BigInt(discount.exp),
    );
    const netCents = grossCents - lineDiscountCents;
    const lineTaxCents = divRoundHalfUp(netCents * tax.n, 100n * 10n ** BigInt(tax.exp));

    subtotalCents += grossCents;
    discountCents += lineDiscountCents;
    taxCents += lineTaxCents;
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
