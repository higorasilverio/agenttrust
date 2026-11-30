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

const PERCENT_SCALE = 1_000_000n; // percents are held as integers with 6 decimals
const HUNDRED_PERCENT = 100n * PERCENT_SCALE;

/** Exact integer for a percent value (up to 6 decimals). */
function scalePercent(percent: number): bigint {
  return BigInt(percent.toFixed(6).replace('.', ''));
}

/** Rounds num/den to the nearest integer, ties up (num >= 0, den > 0). */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function isFiniteNonNegative(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0;
}

function priceToCents(price: unknown): bigint {
  if (!isFiniteNonNegative(price)) throw new RangeError('unitPrice must be a non-negative finite number');
  const cents = Math.round(price * 100);
  if (Math.abs(price * 100 - cents) > 1e-6) throw new RangeError('unitPrice must have at most 2 decimal places');
  return BigInt(cents);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = options?.discountPercent ?? 0;
  if (!isFiniteNonNegative(discountPercent) || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = scalePercent(discountPercent);
  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('each item must be an object');
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxRate = item.taxRatePercent ?? 0;
    if (!isFiniteNonNegative(taxRate)) throw new RangeError('taxRatePercent must be a non-negative finite number');
    const lineCents = priceToCents(item.unitPrice) * BigInt(item.quantity);
    const lineDiscount = roundHalfUp(lineCents * discountScaled, HUNDRED_PERCENT);
    const net = lineCents - lineDiscount;
    tax += roundHalfUp(net * scalePercent(taxRate), HUNDRED_PERCENT);
    subtotal += lineCents;
    discount += lineDiscount;
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
}
