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

/** An exact decimal: value / 10^scale. */
type Decimal = { value: bigint; scale: number };

/**
 * Converts a finite JS number into an exact decimal using its shortest
 * round-trip representation (e.g. 8.25 -> 825 / 10^2).
 * Exponent notation is rejected because it cannot be a sane money/rate input here.
 */
function toDecimal(x: number, name: string): Decimal {
  if (!Number.isFinite(x)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const s = String(x);
  if (/e/i.test(s)) {
    throw new RangeError(`${name} is out of range: ${s}`);
  }
  const negative = s.startsWith('-');
  const unsigned = negative ? s.slice(1) : s;
  const [intPart, fracPart = ''] = unsigned.split('.');
  const digits = BigInt(intPart + fracPart);
  return { value: negative ? -digits : digits, scale: fracPart.length };
}

/** Rescales a decimal to the given (>= its own) scale, returning its integer value. */
function rescale(d: Decimal, scale: number): bigint {
  return d.value * 10n ** BigInt(scale - d.scale);
}

/** Integer division of non-negative numerator/denominator, rounding half up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function assertNonNegativeInteger(x: number, name: string): void {
  if (!Number.isSafeInteger(x) || x < 0) {
    throw new RangeError(`${name} must be a non-negative integer`);
  }
}

function assertPercent(x: number, name: string): void {
  if (!Number.isFinite(x) || x < 0 || x > 100) {
    throw new RangeError(`${name} must be between 0 and 100`);
  }
}

function toSafeNumber(x: bigint, name: string): number {
  const n = Number(x);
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
  assertPercent(discountPercent, 'discountPercent');
  const discount = toDecimal(discountPercent, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (typeof item !== 'object' || item === null) {
      throw new RangeError('each line item must be an object');
    }
    const unitPrice = toDecimal(item.unitPrice, 'unitPrice');
    if (item.unitPrice < 0) {
      throw new RangeError('unitPrice must not be negative');
    }
    if (unitPrice.scale > 2) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    assertNonNegativeInteger(item.quantity, 'quantity');

    const taxRatePercent = item.taxRatePercent ?? 0;
    assertPercent(taxRatePercent, 'taxRatePercent');
    const taxRate = toDecimal(taxRatePercent, 'taxRatePercent');

    // Line gross amount in whole cents (exact, since unitPrice has <= 2 decimals).
    const lineCents = rescale(unitPrice, 2) * BigInt(item.quantity);

    // Discount applied to the line, rounded half up to the cent.
    // discount% = discount.value / 10^discount.scale / 100
    const lineDiscountCents = divRoundHalfUp(
      lineCents * discount.value,
      100n * 10n ** BigInt(discount.scale),
    );
    const discountedCents = lineCents - lineDiscountCents;

    // Tax on the discounted line, rounded half up to the cent.
    const lineTaxCents = divRoundHalfUp(
      discountedCents * taxRate.value,
      100n * 10n ** BigInt(taxRate.scale),
    );

    subtotalCents += lineCents;
    discountCents += lineDiscountCents;
    taxCents += lineTaxCents;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  return {
    subtotalCents: toSafeNumber(subtotalCents, 'subtotalCents'),
    discountCents: toSafeNumber(discountCents, 'discountCents'),
    taxCents: toSafeNumber(taxCents, 'taxCents'),
    totalCents: toSafeNumber(totalCents, 'totalCents'),
  };
}
