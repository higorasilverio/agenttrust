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

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountScaled = toScaledPercent(options?.discountPercent ?? 0, 'discountPercent');
  if (discountScaled > PERCENT_SCALE * 100n) throw new RangeError('discountPercent must be 0 to 100');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const lineCents = toCents(item.unitPrice) * toQuantity(item.quantity);
    const rateScaled = toScaledPercent(item.taxRatePercent ?? 0, 'taxRatePercent');
    const lineDiscount = percentOfRoundHalfUp(lineCents, discountScaled);
    subtotal += lineCents;
    discount += lineDiscount;
    tax += percentOfRoundHalfUp(lineCents - lineDiscount, rateScaled);
  }
  const result = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  if (!Number.isSafeInteger(result.totalCents) || !Number.isSafeInteger(result.subtotalCents)) {
    throw new RangeError('invoice amount too large');
  }
  return result;
}

/** Percent values are handled as integers in units of 1/10000 of a percent. */
const PERCENT_SCALE = 10000n;

function toCents(price: unknown): bigint {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    throw new RangeError('unitPrice must be a non-negative finite number');
  }
  const cents = Math.round(price * 100);
  if (Math.abs(price * 100 - cents) > 1e-6) throw new RangeError('unitPrice has more than 2 decimal places');
  return BigInt(cents);
}

function toQuantity(q: unknown): bigint {
  if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
    throw new RangeError('quantity must be a non-negative integer');
  }
  return BigInt(q);
}

function toScaledPercent(p: unknown, name: string): bigint {
  if (typeof p !== 'number' || !Number.isFinite(p) || p < 0 || p > 1e6) {
    throw new RangeError(`${name} is invalid`);
  }
  return BigInt(Math.round(p * 1e4));
}

/** amount * percent / 100, rounded half up (amounts are never negative). */
function percentOfRoundHalfUp(amount: bigint, scaledPercent: bigint): bigint {
  const divisor = PERCENT_SCALE * 100n;
  return (amount * scaledPercent * 2n + divisor) / (divisor * 2n);
}
