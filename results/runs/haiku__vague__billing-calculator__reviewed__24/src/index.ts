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

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/** An exact rational number num / den, with num >= 0n and den > 0n. */
type Exact = { num: bigint; den: bigint };

/**
 * Converts a finite, non-negative JS number into an exact rational using its
 * shortest round-trip decimal representation (e.g. 8.25 -> 825/100).
 */
function toExact(value: number, name: string): Exact {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} has an unsupported format`);
  }
  const [, intPart, fracPart = '', expPart = '0'] = match;
  let num = BigInt(intPart + fracPart);
  let scale = fracPart.length - Number(expPart);
  if (scale < 0) {
    num *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { num, den: 10n ** BigInt(scale) };
}

/** Rounds num / den half up (ties away from zero, since all values are >= 0). */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function validateItem(item: LineItem, index: number): void {
  if (typeof item !== 'object' || item === null) {
    throw new RangeError(`items[${index}] must be an object`);
  }
  if (!Number.isInteger(item.quantity) || item.quantity < 0) {
    throw new RangeError(`items[${index}].quantity must be a non-negative integer`);
  }
  if (typeof item.unitPrice !== 'number' || !Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
    throw new RangeError(`items[${index}].unitPrice must be a finite, non-negative number`);
  }
  if (item.taxRatePercent !== undefined) {
    toExact(item.taxRatePercent, `items[${index}].taxRatePercent`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent)) {
    throw new RangeError('discountPercent must be a finite number');
  }
  if (discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = toExact(discountPercent, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  items.forEach((item, index) => {
    validateItem(item, index);

    // Unit price in dollars -> exact integer cents. Must have at most 2 decimals.
    const price = toExact(item.unitPrice, `items[${index}].unitPrice`);
    const unitCentsNumerator = price.num * 100n;
    if (unitCentsNumerator % price.den !== 0n) {
      throw new RangeError(`items[${index}].unitPrice must have at most 2 decimal places`);
    }
    const lineSubtotal = (unitCentsNumerator / price.den) * BigInt(item.quantity);

    // Invoice discount applied to the line, rounded half up to the cent.
    const lineDiscount = roundHalfUp(lineSubtotal * discount.num, 100n * discount.den);
    const discounted = lineSubtotal - lineDiscount;

    // Line tax on the discounted amount, rounded half up to the cent.
    const rate = toExact(item.taxRatePercent ?? 0, `items[${index}].taxRatePercent`);
    const lineTax = roundHalfUp(discounted * rate.num, 100n * rate.den);

    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  });

  const totalCents = subtotalCents - discountCents + taxCents;

  // Every reported amount must be representable exactly as a JS number.
  const outputs: Record<string, bigint> = {
    subtotalCents,
    discountCents,
    taxCents,
    totalCents,
  };
  for (const [name, value] of Object.entries(outputs)) {
    if (value > MAX_SAFE || value < -MAX_SAFE) {
      throw new RangeError(`${name} exceeds the safe integer range`);
    }
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
}
