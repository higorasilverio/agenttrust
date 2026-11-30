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

const SCALE = 10000; // percentages supported to 4 decimal places
const PCT_DEN = 100n * BigInt(SCALE);

function toScaled(value: number, factor: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const scaled = Math.round(value * factor);
  if (Math.abs(value * factor - scaled) > 1e-6) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Round-half-up of num/den for non-negative num, positive den. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('invalid options');
  const disc = toScaled(options.discountPercent ?? 0, SCALE, 'discountPercent');
  if (disc < 0n || disc > PCT_DEN) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const price = toScaled(item.unitPrice, 100, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaled(item.taxRatePercent ?? 0, SCALE, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const line = price * BigInt(q);
    const lineDiscount = divRoundHalfUp(line * disc, PCT_DEN);
    const net = line - lineDiscount;
    subtotal += line;
    discount += lineDiscount;
    tax += divRoundHalfUp(net * rate, PCT_DEN);
  }
  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return out;
}
