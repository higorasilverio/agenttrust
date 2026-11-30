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

/** Parses a finite number into an exact decimal: value = int / 10^scale. */
function toDecimal(n: number, name: string): { int: bigint; scale: number } {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new RangeError(`${name} must be a finite number`);
  const s = String(n);
  if (/e/i.test(s)) throw new RangeError(`${name} is out of supported range`);
  const [whole, frac = ''] = s.split('.');
  return { int: BigInt(whole + frac), scale: frac.length };
}

/** Round half up of a/b for non-negative a and positive b. */
function divRoundHalfUp(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  const disc = toDecimal(options.discountPercent ?? 0, 'discountPercent');
  const discDen = 100n * 10n ** BigInt(disc.scale);
  if (disc.int < 0n || disc.int > discDen) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toDecimal(item.unitPrice, 'unitPrice');
    if (price.int < 0n) throw new RangeError('unitPrice must not be negative');
    if (price.scale > 2) throw new RangeError('unitPrice must have at most 2 decimal places');
    const priceCents = price.int * 10n ** BigInt(2 - price.scale);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const lineCents = priceCents * BigInt(item.quantity);

    const rate = toDecimal(item.taxRatePercent ?? 0, 'taxRatePercent');
    if (rate.int < 0n) throw new RangeError('taxRatePercent must not be negative');
    const rateDen = 100n * 10n ** BigInt(rate.scale);

    const lineDiscount = divRoundHalfUp(lineCents * disc.int, discDen);
    const net = lineCents - lineDiscount;
    const lineTax = divRoundHalfUp(net * rate.int, rateDen);

    subtotal += lineCents;
    discount += lineDiscount;
    tax += lineTax;
  }

  const total = subtotal - discount + tax;
  if (total > BigInt(Number.MAX_SAFE_INTEGER) || subtotal > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('invoice amount too large');
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
