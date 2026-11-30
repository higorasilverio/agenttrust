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

/**
 * A non-negative decimal value `v / 10^scale`, taken from the shortest
 * round-trip string form of a JS number so that e.g. 8.25 is exactly 825/10^2.
 */
type Decimal = { v: bigint; scale: number };

function toDecimal(n: number, name: string): Decimal {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(n));
  if (!m) {
    throw new RangeError(`${name} could not be read as a decimal`);
  }
  const frac = m[2] ?? '';
  const exp = m[3] ? Number(m[3]) : 0;
  let v = BigInt(m[1] + frac);
  let scale = frac.length - exp;
  if (scale < 0) {
    v *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { v, scale };
}

/** Integer division of non-negative num/den, rounding half up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** Applies a percentage (given as a Decimal) to an amount in cents, rounding half up. */
function percentOf(amountCents: bigint, percent: Decimal): bigint {
  return divRoundHalfUp(amountCents * percent.v, 100n * 10n ** BigInt(percent.scale));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discountPercent = toDecimal(options.discountPercent ?? 0, 'discountPercent');
  if (100n * 10n ** BigInt(discountPercent.scale) < discountPercent.v) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }

    const price = toDecimal(item.unitPrice, `${label}.unitPrice`);
    if (price.scale > 2) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = price.v * 10n ** BigInt(2 - price.scale);

    if (typeof item.quantity !== 'number' || !Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    const rate = toDecimal(item.taxRatePercent ?? 0, `${label}.taxRatePercent`);

    // Each line: gross -> discount (rounded) -> net -> tax (rounded). Lines are summed afterwards.
    const lineGross = unitCents * BigInt(item.quantity);
    const lineDiscount = percentOf(lineGross, discountPercent);
    const lineNet = lineGross - lineDiscount;
    const lineTax = percentOf(lineNet, rate);

    subtotalCents += lineGross;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  const result = {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
  for (const [key, value] of Object.entries(result)) {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`${key} is outside the safe integer range`);
    }
  }
  return result;
}
