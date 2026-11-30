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

/** Parse a finite non-negative number into an exact decimal: value = int / 10^scale. */
function toDecimal(n: number, name: string): { int: bigint; scale: number } {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(n));
  if (!m) throw new RangeError(`${name} is invalid`);
  const frac = m[2] ?? '';
  let scale = frac.length - Number(m[3] ?? 0);
  let int = BigInt(m[1] + frac);
  if (scale < 0) {
    int *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { int, scale };
}

/** Round num/den half up (non-negative values). */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function toSafeNumber(v: bigint): number {
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Amount too large');
  return Number(v);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options invalid');

  const discountRaw = options.discountPercent ?? 0;
  const disc = toDecimal(discountRaw, 'discountPercent');
  if (discountRaw > 100) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toDecimal(item.unitPrice, 'unitPrice');
    if (price.scale > 2) throw new RangeError('unitPrice has more than 2 decimal places');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toDecimal(item.taxRatePercent ?? 0, 'taxRatePercent');

    const priceCents = price.int * 10n ** BigInt(2 - price.scale);
    const gross = priceCents * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(gross * disc.int, 100n * 10n ** BigInt(disc.scale));
    // Tax uses the exact (unrounded) discounted net, so the discount rounding
    // does not compound into the tax rounding.
    const dDen = 100n * 10n ** BigInt(disc.scale);
    const exactNetNum = gross * (dDen - disc.int); // net = exactNetNum / dDen
    const lineTax = divRoundHalfUp(exactNetNum * rate.int, dDen * 100n * 10n ** BigInt(rate.scale));

    subtotal += gross;
    discount += lineDiscount;
    tax += lineTax;
  }

  return {
    subtotalCents: toSafeNumber(subtotal),
    discountCents: toSafeNumber(discount),
    taxCents: toSafeNumber(tax),
    totalCents: toSafeNumber(subtotal - discount + tax),
  };
}
