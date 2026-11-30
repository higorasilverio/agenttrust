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

const RATE_SCALE = 10000; // percentages are handled with up to 4 decimals

function toCents(dollars: unknown): number {
  if (typeof dollars !== 'number' || !Number.isFinite(dollars) || dollars < 0) {
    throw new RangeError('unitPrice must be a non-negative finite number');
  }
  const cents = Math.round(dollars * 100);
  if (Math.abs(dollars * 100 - cents) > 1e-6) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  if (!Number.isSafeInteger(cents)) throw new RangeError('unitPrice too large');
  return cents;
}

/** Percentage -> integer in 1/10000 of a percent. */
function toScaledPercent(p: unknown, name: string, max: number): bigint {
  if (typeof p !== 'number' || !Number.isFinite(p) || p < 0 || p > max) {
    throw new RangeError(`${name} out of range`);
  }
  const scaled = Math.round(p * RATE_SCALE);
  if (Math.abs(p * RATE_SCALE - scaled) > 1e-6) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Round half up of cents * percent / 100, with percent scaled by RATE_SCALE. Non-negative inputs. */
function percentOf(cents: bigint, scaledPercent: bigint): bigint {
  const d = BigInt(100 * RATE_SCALE);
  return (cents * scaledPercent * 2n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discount = toScaledPercent(options?.discountPercent ?? 0, 'discountPercent', 100);

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const unit = toCents(item.unitPrice);
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaledPercent(item.taxRatePercent ?? 0, 'taxRatePercent', Infinity);

    const line = BigInt(unit) * BigInt(q);
    const lineDiscount = percentOf(line, discount);
    subtotal += line;
    discountTotal += lineDiscount;
    tax += percentOf(line - lineDiscount, rate);
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
}
