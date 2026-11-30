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

/** An exact decimal value: value = num / 10^scale. */
type Decimal = { num: bigint; scale: number };

const DECIMAL_RE = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i;

/**
 * Converts a finite JS number to its exact shortest decimal form
 * (e.g. 8.25 -> 825 / 10^2). Relies on String(x) being the shortest
 * round-tripping representation, so 8.25 becomes exactly 8.25, not the
 * binary approximation.
 */
function toDecimal(x: number): Decimal {
  const m = DECIMAL_RE.exec(String(x));
  if (!m) throw new RangeError(`Not a finite decimal number: ${x}`);
  const [, sign, intPart, fracPart = '', expPart = '0'] = m;
  let digits = BigInt(intPart + fracPart);
  let scale = fracPart.length - Number(expPart);
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { num: sign ? -digits : digits, scale };
}

/** Divides a non-negative rational by a positive one, rounding half up. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

function requireFiniteNumber(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  return value;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }

  const discountPercent = requireFiniteNumber(options.discountPercent ?? 0, 'discountPercent');
  if (discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = toDecimal(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;
  let totalCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`${label} must be an object`);
    }
    const unitPrice = requireFiniteNumber(item.unitPrice, `${label}.unitPrice`);
    if (unitPrice < 0) throw new RangeError(`${label}.unitPrice must not be negative`);

    const price = toDecimal(unitPrice);
    if (price.scale > 2) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    // Unit price in cents, exact because scale <= 2.
    const unitCents = price.num * 10n ** BigInt(2 - price.scale);

    const quantity = item.quantity;
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    const taxRatePercent = requireFiniteNumber(item.taxRatePercent ?? 0, `${label}.taxRatePercent`);
    if (taxRatePercent < 0) throw new RangeError(`${label}.taxRatePercent must not be negative`);
    const taxRate = toDecimal(taxRatePercent);

    // Line amounts in cents, all exact integers after rounding.
    const grossCents = unitCents * BigInt(quantity);

    // Discount on the line: gross * d / 100, where d = discount.num / 10^discount.scale.
    const lineDiscountCents = divRoundHalfUp(
      grossCents * discount.num,
      100n * 10n ** BigInt(discount.scale),
    );
    const netCents = grossCents - lineDiscountCents;

    // Tax on the discounted line: net * t / 100, where t = taxRate.num / 10^taxRate.scale.
    const lineTaxCents = divRoundHalfUp(
      netCents * taxRate.num,
      100n * 10n ** BigInt(taxRate.scale),
    );

    subtotalCents += grossCents;
    discountCents += lineDiscountCents;
    taxCents += lineTaxCents;
    totalCents += netCents + lineTaxCents;
  }

  const result: Invoice = {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
  for (const [key, value] of Object.entries(result)) {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`${key} is out of the safe integer range`);
    }
  }
  return result;
}
