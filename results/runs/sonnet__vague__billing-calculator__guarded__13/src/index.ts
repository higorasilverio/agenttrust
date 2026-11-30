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

function scaled(value: unknown, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative finite number`);
  }
  const factor = 10 ** decimals;
  const n = Math.round(value * factor);
  if (Math.abs(n / factor - value) > 1e-9 * Math.max(1, value)) {
    throw new RangeError(`${name} has more than ${decimals} decimal places`);
  }
  return BigInt(n);
}

/** Integer division rounding half up (non-negative operands). */
function divHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

const RATE_SCALE = 10_000n; // percentages carry up to 4 decimals
const RATE_DEN = 100n * RATE_SCALE;

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = scaled(options.discountPercent ?? 0, 4, 'discountPercent');
  if (discount > 100n * RATE_SCALE) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = scaled(item.unitPrice, 2, 'unitPrice');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    const line = price * BigInt(item.quantity);
    const lineDiscount = divHalfUp(line * discount, RATE_DEN);
    subtotal += line;
    discountTotal += lineDiscount;
    tax += divHalfUp((line - lineDiscount) * rate, RATE_DEN);
  }

  const result = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
  if (!Object.values(result).every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return result;
}
