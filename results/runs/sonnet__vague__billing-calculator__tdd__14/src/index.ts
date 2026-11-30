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

/** Divide a/b (b > 0, a >= 0) rounding half up, using exact BigInt math. */
function divRoundHalfUp(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

function toCents(dollars: number): bigint {
  const cents = Math.round(dollars * 100);
  if (Math.abs(dollars * 100 - cents) > 1e-6) throw new RangeError('unitPrice has more than 2 decimal places');
  return BigInt(cents);
}

/** Percent -> integer in 1/10000ths of a percent. */
function scalePercent(p: number): bigint {
  return BigInt(Math.round(p * 10000));
}

const PERCENT_DENOM = 1_000_000n; // 100 * 10000

function checkPercent(p: unknown, name: string, max: number): number {
  if (typeof p !== 'number' || !Number.isFinite(p) || p < 0 || p > max) {
    throw new RangeError(`${name} out of range`);
  }
  return p;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discount = scalePercent(checkPercent(options?.discountPercent ?? 0, 'discountPercent', 100));
  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    const price = item?.unitPrice;
    if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
      throw new RangeError('invalid unitPrice');
    }
    const qty = item.quantity;
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 0) {
      throw new RangeError('invalid quantity');
    }
    const rate = scalePercent(checkPercent(item.taxRatePercent ?? 0, 'taxRatePercent', 1e6));
    const gross = toCents(price) * BigInt(qty);
    const lineDiscount = divRoundHalfUp(gross * discount, PERCENT_DENOM);
    const net = gross - lineDiscount;
    subtotal += gross;
    discountTotal += lineDiscount;
    tax += divRoundHalfUp(net * rate, PERCENT_DENOM);
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
}
