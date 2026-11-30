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

const SCALE = 10000; // percent values supported to 4 decimal places

function toScaled(v: unknown, scale: number, name: string, max = Infinity): bigint {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) {
    throw new RangeError(`Invalid ${name}: ${String(v)}`);
  }
  const s = Math.round(v * scale);
  if (Math.abs(v * scale - s) > 1e-6 * Math.max(1, s / 1e6)) {
    throw new RangeError(`${name} has too many decimal places: ${v}`);
  }
  return BigInt(s);
}

/** Round num/den half up (non-negative values). */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discount = toScaled(options?.discountPercent ?? 0, SCALE, 'discountPercent', 100);
  const den = BigInt(SCALE) * 100n;
  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (!item || typeof item !== 'object') throw new RangeError('Invalid item');
    const price = toScaled(item.unitPrice, 100, 'unitPrice');
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`Invalid quantity: ${String(item.quantity)}`);
    }
    const rate = toScaled(item.taxRatePercent ?? 0, SCALE, 'taxRatePercent');
    const gross = price * BigInt(item.quantity);
    const lineDiscount = divRound(gross * discount, den);
    const net = gross - lineDiscount;
    subtotal += gross;
    discountTotal += lineDiscount;
    tax += divRound(net * rate, den);
  }
  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('Amount too large');
  return out;
}
