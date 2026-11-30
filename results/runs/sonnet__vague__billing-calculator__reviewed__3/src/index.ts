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

/** Parse a finite number into an exact decimal: value = int / 10^scale. */
function toDecimal(n: number, name: string): { int: bigint; scale: number } {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new RangeError(`${name} must be a finite number`);
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(n.toString());
  if (!m) throw new RangeError(`${name} is invalid`);
  const frac = m[3] ?? '';
  let scale = frac.length - Number(m[4] ?? 0);
  let int = BigInt(m[2] + frac);
  if (scale < 0) {
    int *= 10n ** BigInt(-scale);
    scale = 0;
  }
  while (scale > 0 && int % 10n === 0n) {
    int /= 10n;
    scale--;
  }
  return { int: m[1] ? -int : int, scale };
}

/** round(num/den) half up, num >= 0, den > 0. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const disc = toDecimal(options.discountPercent ?? 0, 'discountPercent');
  if (disc.int < 0n || disc.int > 100n * 10n ** BigInt(disc.scale)) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discDen = 100n * 10n ** BigInt(disc.scale);
  const keepNum = discDen - disc.int;

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toDecimal(item.unitPrice, 'unitPrice');
    if (price.int < 0n || price.scale > 2) throw new RangeError('unitPrice must be >= 0 with at most 2 decimals');
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toDecimal(item.taxRatePercent ?? 0, 'taxRatePercent');
    if (rate.int < 0n) throw new RangeError('taxRatePercent must be >= 0');

    const cents = price.int * 10n ** BigInt(2 - price.scale);
    const base = cents * BigInt(item.quantity);
    const discounted = divRoundHalfUp(base * keepNum, discDen);
    const lineTax = divRoundHalfUp(discounted * rate.int, 100n * 10n ** BigInt(rate.scale));
    subtotal += base;
    discount += base - discounted;
    tax += lineTax;
  }
  const total = subtotal - discount + tax;
  for (const v of [subtotal, discount, tax, total]) {
    if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('amount too large');
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
