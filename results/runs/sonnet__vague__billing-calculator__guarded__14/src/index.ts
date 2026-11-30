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

const PCT_SCALE = 10000n; // percentages are handled with up to 4 decimals, as exact integers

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

function toScaledPercent(value: number | undefined, name: string, max: number): bigint {
  if (value === undefined) return 0n;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be a number between 0 and ${max}`);
  }
  const scaled = Math.round(value * 10000);
  if (Math.abs(value * 10000 - scaled) > 1e-6) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** cents * percent, rounded half up to a whole cent. */
function percentOf(cents: bigint, scaledPercent: bigint): bigint {
  const denom = 100n * PCT_SCALE;
  return (cents * scaledPercent * 2n + denom) / (2n * denom);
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
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaledPercent(item.taxRatePercent, 'taxRatePercent', 1e9);
    const line = toCents(item.unitPrice) * BigInt(q);
    const lineDiscount = percentOf(line, discount);
    subtotal += line;
    discountTotal += lineDiscount;
    tax += percentOf(line - lineDiscount, rate);
  }
  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return out;
}
