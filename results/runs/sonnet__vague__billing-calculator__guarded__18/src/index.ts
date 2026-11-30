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

const RATE_SCALE = 10000; // percentages kept with 4 decimals
const DEN = BigInt(100 * RATE_SCALE);

function toCents(price: number): number {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    throw new RangeError('unitPrice must be a non-negative finite number');
  }
  const c = Math.round(price * 100);
  if (Math.abs(c - price * 100) > 1e-6) throw new RangeError('unitPrice has more than 2 decimal places');
  return c;
}

function toRate(p: number | undefined, name: string, max: number): bigint {
  const v = p ?? 0;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) {
    throw new RangeError(`${name} out of range`);
  }
  const r = Math.round(v * RATE_SCALE);
  if (Math.abs(r - v * RATE_SCALE) > 1e-6) throw new RangeError(`${name} has too many decimal places`);
  return BigInt(r);
}

/** amount * rate% rounded half up (all values non-negative). */
function pct(amount: bigint, rate: bigint): bigint {
  return (amount * rate + DEN / 2n) / DEN;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discRate = toRate(options?.discountPercent, 'discountPercent', 100);
  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (!item || typeof item !== 'object') throw new RangeError('invalid item');
    const cents = toCents(item.unitPrice);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxRate = toRate(item.taxRatePercent, 'taxRatePercent', Infinity);
    const gross = BigInt(cents) * BigInt(item.quantity);
    const disc = pct(gross, discRate);
    subtotal += gross;
    discount += disc;
    tax += pct(gross - disc, taxRate);
  }
  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  if (!Number.isSafeInteger(out.totalCents)) throw new RangeError('amount too large');
  return out;
}
