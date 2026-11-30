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

const SCALE = 10; // decimal digits kept for percentages
const PCT_DEN = 100n * 10n ** BigInt(SCALE);

/** Parse a finite non-negative number into a BigInt scaled by 10^SCALE. */
function scaled(x: number, name: string): bigint {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  const s = x.toFixed(SCALE);
  if (Math.abs(Number(s) - x) > 1e-12 * Math.max(1, x)) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  const [i, f = ''] = s.split('.');
  return BigInt(i + f.padEnd(SCALE, '0'));
}

/** Round n/d half up (n >= 0, d > 0). */
function roundDiv(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

function toCents(price: number): bigint {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    throw new RangeError('unitPrice must be a finite non-negative number');
  }
  const cents = Math.round(price * 100);
  if (Math.abs(price * 100 - cents) > 1e-6) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return BigInt(cents);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = scaled(options.discountPercent ?? 0, 'discountPercent');
  if (discount > 100n * 10n ** BigInt(SCALE)) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const q = item.quantity;
    if (!Number.isSafeInteger(q) || q < 0) throw new RangeError('quantity must be a non-negative integer');
    const rate = scaled(item.taxRatePercent ?? 0, 'taxRatePercent');
    const line = toCents(item.unitPrice) * BigInt(q);
    const lineDiscount = roundDiv(line * discount, PCT_DEN);
    const net = line - lineDiscount;
    subtotal += line;
    discountTotal += lineDiscount;
    tax += roundDiv(net * rate, PCT_DEN);
  }
  const total = subtotal - discountTotal + tax;
  for (const v of [subtotal, discountTotal, tax, total]) {
    if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('amount too large');
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
