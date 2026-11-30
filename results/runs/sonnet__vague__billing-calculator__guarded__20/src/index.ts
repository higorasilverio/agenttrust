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

const PCT_SCALE = 10000n; // percents are held as integers with 4 decimals

function toCents(price: number): bigint {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    throw new RangeError('unitPrice must be a non-negative finite number');
  }
  const cents = Math.round(price * 100);
  if (Math.abs(price * 100 - cents) > 1e-6) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return BigInt(cents);
}

function toScaledPercent(p: number | undefined, name: string, max?: number): bigint {
  if (p === undefined) return 0n;
  if (typeof p !== 'number' || !Number.isFinite(p) || p < 0 || (max !== undefined && p > max)) {
    throw new RangeError(`${name} is out of range`);
  }
  return BigInt(Math.round(p * 10000));
}

/** Round half up of num / den (non-negative integers). */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = toScaledPercent(options.discountPercent, 'discountPercent', 100);
  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toCents(item.unitPrice);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaledPercent(item.taxRatePercent, 'taxRatePercent');
    const line = price * BigInt(item.quantity);
    const lineDiscount = divRound(line * discount, 100n * PCT_SCALE);
    const net = line - lineDiscount;
    subtotal += line;
    discountTotal += lineDiscount;
    tax += divRound(net * rate, 100n * PCT_SCALE);
  }
  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return out;
}
