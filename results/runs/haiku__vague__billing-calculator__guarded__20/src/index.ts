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

/** An exact non-negative decimal: value = n / 10^k. */
type Decimal = { n: bigint; k: number };

/**
 * Parses a finite, non-negative JS number into an exact decimal.
 * Uses the shortest round-trip representation (Number#toString), so
 * 8.25 becomes 825 / 10^2 instead of a binary approximation.
 */
function toDecimal(x: number, name: string): Decimal {
  if (!Number.isFinite(x) || x < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(x.toString());
  if (!m) {
    throw new RangeError(`${name} could not be parsed`);
  }
  const fraction = m[2] ?? '';
  let digits = m[1] + fraction;
  let k = fraction.length - Number(m[3] ?? 0);
  if (k < 0) {
    digits += '0'.repeat(-k);
    k = 0;
  }
  return { n: BigInt(digits), k };
}

/** Rounds a non-negative rational num / den to the nearest integer, halves up. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

const POW10 = (k: number): bigint => 10n ** BigInt(k);

function assertPrice(unitPrice: number): bigint {
  const d = toDecimal(unitPrice, 'unitPrice');
  if (d.k > 2) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  // n / 10^k dollars == n * 10^(2-k) / 100 * 100 => cents = n * 10^(2-k)
  return d.n * POW10(2 - d.k);
}

function assertQuantity(quantity: number): bigint {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError('quantity must be a non-negative integer');
  }
  return BigInt(quantity);
}

function assertPercent(value: number, name: string, max: number): Decimal {
  const d = toDecimal(value, name);
  if (value > max) {
    throw new RangeError(`${name} must be between 0 and ${max}`);
  }
  return d;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discount = assertPercent(options.discountPercent ?? 0, 'discountPercent', 100);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError('each item must be an object');
    }
    const unitCents = assertPrice(item.unitPrice);
    const quantity = assertQuantity(item.quantity);
    const taxRate = assertPercent(item.taxRatePercent ?? 0, 'taxRatePercent', Number.MAX_VALUE);

    // Line gross, in cents, exact integer.
    const gross = unitCents * quantity;

    // Discount per line, half up: gross * (d.n / 10^d.k) / 100.
    const lineDiscount = roundHalfUp(gross * discount.n, POW10(discount.k) * 100n);
    const net = gross - lineDiscount;

    // Tax per line on the discounted amount, half up: net * (t.n / 10^t.k) / 100.
    const lineTax = roundHalfUp(net * taxRate.n, POW10(taxRate.k) * 100n);

    subtotalCents += gross;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
}
