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

/** Exact decimal value: num / den, with den > 0. */
type Decimal = { num: bigint; den: bigint };

/**
 * Converts a finite, non-negative number to an exact decimal using the
 * shortest representation that round-trips (i.e. the digits the user typed).
 */
function toDecimal(value: number): Decimal {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`cannot represent ${value} as a decimal`);
  }
  const [, whole, fraction = '', exponent = '0'] = match;
  const digits = BigInt(whole + fraction);
  const scale = Number(exponent) - fraction.length; // value = digits * 10^scale
  return scale >= 0
    ? { num: digits * 10n ** BigInt(scale), den: 1n }
    : { num: digits, den: 10n ** BigInt(-scale) };
}

/** Rounds num / den (both >= 0) to the nearest integer, ties rounding up. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function requireFinite(value: number, name: string, min: number): void {
  if (!Number.isFinite(value) || value < min) {
    throw new RangeError(`${name} must be a finite number >= ${min}`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountRate = toDecimal(discountPercent);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    requireFinite(item.unitPrice, 'unitPrice', 0);
    const unit = toDecimal(item.unitPrice);
    if ((unit.num * 100n) % unit.den !== 0n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be an integer >= 0');
    }
    const taxRatePercent = item.taxRatePercent ?? 0;
    requireFinite(taxRatePercent, 'taxRatePercent', 0);
    const taxRate = toDecimal(taxRatePercent);

    const grossCents = ((unit.num * 100n) / unit.den) * BigInt(item.quantity);
    const lineDiscount = roundHalfUp(grossCents * discountRate.num, discountRate.den * 100n);
    const netCents = grossCents - lineDiscount;
    const lineTax = roundHalfUp(netCents * taxRate.num, taxRate.den * 100n);

    subtotal += grossCents;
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
