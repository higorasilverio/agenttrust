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
type Decimal = { n: bigint; scale: bigint };

/**
 * Converts a JS number to an exact decimal using its shortest round-trip
 * representation (so 8.25 becomes 825 / 10^2, not a binary approximation).
 */
function toDecimal(x: number, name: string): Decimal {
  if (!Number.isFinite(x)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x));
  if (!match) {
    throw new RangeError(`${name} is not a valid number`);
  }
  const [, sign, intPart, fracPart = '', expPart = '0'] = match;
  const digits = BigInt(intPart + fracPart) * (sign === '-' ? -1n : 1n);
  const power = Number(expPart) - fracPart.length;
  if (power >= 0) {
    return { n: digits * 10n ** BigInt(power), scale: 0n };
  }
  return { n: digits, scale: BigInt(-power) };
}

/** Divides num by den (num >= 0, den > 0), rounding half up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (num * 2n + den) / (2n * den);
}

/** Returns the exact value of a percentage as a fraction (percent / 100). */
function percentFraction(p: Decimal): { num: bigint; den: bigint } {
  return { num: p.n, den: 10n ** p.scale * 100n };
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} is out of safe integer range`);
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = percentFraction(toDecimal(discountPercent, 'discountPercent'));

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;

  items.forEach((item, index) => {
    const label = `items[${index}]`;
    const { unitPrice, quantity, taxRatePercent = 0 } = item;

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError(`${label}.unitPrice must be a non-negative finite number`);
    }
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
      throw new RangeError(`${label}.taxRatePercent must be a non-negative finite number`);
    }

    // Price in exact cents: unitPrice has at most 2 decimal places.
    const price = toDecimal(unitPrice, `${label}.unitPrice`);
    const priceCentsTimes = price.n * 100n;
    const divisor = 10n ** price.scale;
    if (priceCentsTimes % divisor !== 0n) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = priceCentsTimes / divisor;
    const lineCents = unitCents * BigInt(quantity);

    const lineDiscount = divRoundHalfUp(lineCents * discount.num, discount.den);
    const taxable = lineCents - lineDiscount;

    const taxRate = percentFraction(toDecimal(taxRatePercent, `${label}.taxRatePercent`));
    const lineTax = divRoundHalfUp(taxable * taxRate.num, taxRate.den);

    subtotal += lineCents;
    discountTotal += lineDiscount;
    taxTotal += lineTax;
  });

  const total = subtotal - discountTotal + taxTotal;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotalCents'),
    discountCents: toSafeNumber(discountTotal, 'discountCents'),
    taxCents: toSafeNumber(taxTotal, 'taxCents'),
    totalCents: toSafeNumber(total, 'totalCents'),
  };
}
