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

const PCT_SCALE = 10000n; // percentages kept to 4 decimal places

/** Converts a finite number to an integer scaled by 10^decimals, rejecting extra precision. */
function scale(value: unknown, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const factor = 10 ** decimals;
  const scaled = Math.round(value * factor);
  if (Math.abs(value * factor - scaled) > 1e-6 || !Number.isSafeInteger(scaled)) {
    throw new RangeError(`${name} has too many decimal places or is too large`);
  }
  return BigInt(scaled);
}

/** Rounds num/den half up (num >= 0, den > 0). */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function toSafeNumber(n: bigint): number {
  if (n > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Invoice amount too large');
  return Number(n);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  const discountPct = scale(options.discountPercent ?? 0, 4, 'discountPercent');
  if (discountPct < 0n || discountPct > 100n * PCT_SCALE) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = scale(item.unitPrice, 2, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scale(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const base = price * BigInt(q);
    const lineDiscount = divRoundHalfUp(base * discountPct, 100n * PCT_SCALE);
    const net = base - lineDiscount;
    const lineTax = divRoundHalfUp(net * rate, 100n * PCT_SCALE);

    subtotal += base;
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
