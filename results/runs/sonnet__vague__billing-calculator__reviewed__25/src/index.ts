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
function toDecimal(n: unknown, name: string): { int: bigint; scale: number } {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new RangeError(`${name} must be a finite number`);
  let str = String(n);
  if (/e/i.test(str)) {
    if (Math.abs(n) >= 1e21) throw new RangeError(`${name} is too large`);
    str = n.toFixed(20);
  }
  const neg = str.startsWith('-');
  if (neg) str = str.slice(1);
  const [whole, frac = ''] = str.split('.');
  const trimmed = frac.replace(/0+$/, '');
  const int = BigInt(whole + trimmed);
  return { int: neg ? -int : int, scale: trimmed.length };
}

/** Round num/den half up (den > 0, num >= 0). */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** Round amount * (pct / 100) half up, where amount is a non-negative integer. */
function percentOf(amount: bigint, pct: { int: bigint; scale: number }): bigint {
  return divRoundHalfUp(amount * pct.int, 100n * 10n ** BigInt(pct.scale));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  const discount = toDecimal(options.discountPercent ?? 0, 'discountPercent');
  if (discount.int < 0n || discount.int > 100n * 10n ** BigInt(discount.scale)) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toDecimal(item.unitPrice, 'unitPrice');
    if (price.int < 0n) throw new RangeError('unitPrice must not be negative');
    if (price.scale > 2) throw new RangeError('unitPrice must have at most 2 decimal places');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toDecimal(item.taxRatePercent ?? 0, 'taxRatePercent');
    if (rate.int < 0n) throw new RangeError('taxRatePercent must not be negative');

    const unitCents = price.int * 10n ** BigInt(2 - price.scale);
    const base = unitCents * BigInt(item.quantity);
    // Round the discounted line amount half up; the discount is the remainder.
    const keep = { int: 100n * 10n ** BigInt(discount.scale) - discount.int, scale: discount.scale };
    const net = percentOf(base, keep);
    const lineDiscount = base - net;

    subtotal += base;
    discountTotal += lineDiscount;
    tax += percentOf(net, rate);
  }

  const total = subtotal - discountTotal + tax;
  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('invoice amount too large');
  return out;
}
