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

/** An exact decimal value: value = int / 10^scale. */
type Decimal = { int: bigint; scale: number };

/**
 * Converts a finite, non-negative JS number into an exact decimal.
 * Uses the shortest round-trip representation (String(n)), so 8.25 -> 825 / 10^2.
 */
function toDecimal(n: number, name: string): Decimal {
  if (!Number.isFinite(n) || n < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(n));
  if (!m) {
    throw new RangeError(`${name} could not be parsed`);
  }
  const frac = m[2] ?? '';
  const exp = m[3] ? Number(m[3]) : 0;
  let digits = m[1] + frac;
  let scale = frac.length - exp;
  if (scale < 0) {
    digits += '0'.repeat(-scale);
    scale = 0;
  }
  return { int: BigInt(digits), scale };
}

/** Divides num by den, rounding half up (ties away from zero; all inputs are non-negative). */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** Converts a dollar price into whole cents, requiring at most 2 decimal places. */
function dollarsToCents(price: number, name: string): bigint {
  const { int, scale } = toDecimal(price, name);
  if (scale <= 2) {
    return int * 10n ** BigInt(2 - scale);
  }
  const divisor = 10n ** BigInt(scale - 2);
  if (int % divisor !== 0n) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return int / divisor;
}

function checkQuantity(quantity: number): bigint {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError('quantity must be a non-negative integer');
  }
  return BigInt(quantity);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountRate = toDecimal(discountPercent, 'discountPercent');
  // Rate as a fraction: discountRate.int / (100 * 10^discountRate.scale)
  const discountDen = 100n * 10n ** BigInt(discountRate.scale);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (typeof item !== 'object' || item === null) {
      throw new RangeError('each line item must be an object');
    }
    const unitCents = dollarsToCents(item.unitPrice, 'unitPrice');
    const quantity = checkQuantity(item.quantity);
    const taxRatePercent = item.taxRatePercent ?? 0;
    const taxRate = toDecimal(taxRatePercent, 'taxRatePercent');

    const grossCents = unitCents * quantity;
    const lineDiscount = divRoundHalfUp(grossCents * discountRate.int, discountDen);
    const netCents = grossCents - lineDiscount;

    // Tax rate as a fraction: taxRate.int / (100 * 10^taxRate.scale)
    const taxDen = 100n * 10n ** BigInt(taxRate.scale);
    const lineTax = divRoundHalfUp(netCents * taxRate.int, taxDen);

    subtotalCents += grossCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  const result = {
    subtotalCents: subtotalCents,
    discountCents: discountCents,
    taxCents: taxCents,
    totalCents: totalCents,
  };
  for (const [key, value] of Object.entries(result)) {
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new RangeError(`${key} exceeds the safe integer range`);
    }
  }

  return {
    subtotalCents: Number(result.subtotalCents),
    discountCents: Number(result.discountCents),
    taxCents: Number(result.taxCents),
    totalCents: Number(result.totalCents),
  };
}
