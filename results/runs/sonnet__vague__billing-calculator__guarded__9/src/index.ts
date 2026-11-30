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

/** Converts a decimal number to an integer scaled by 10^decimals; throws if it has more decimals. */
function toScaled(value: unknown, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const raw = value * 10 ** decimals;
  const scaled = Math.round(raw);
  if (Math.abs(raw - scaled) > 1e-6 || !Number.isSafeInteger(scaled)) {
    throw new RangeError(`${name} has too many decimal places or is too large`);
  }
  return BigInt(scaled);
}

/** Round half up of num/den for non-negative num and positive den. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  // Percentages allow up to 4 decimals (e.g. 8.875), scaled by 1e4 => denominator 1e6.
  const PCT_DEN = 1_000_000n;
  const discountScaled = toScaled(options.discountPercent ?? 0, 4, 'discountPercent');
  if (discountScaled < 0n || discountScaled > 1_000_000n) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toScaled(item.unitPrice, 2, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    const qty = item.quantity;
    if (typeof qty !== 'number' || !Number.isSafeInteger(qty) || qty < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaled(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const line = price * BigInt(qty);
    const lineDiscount = divRoundHalfUp(line * discountScaled, PCT_DEN);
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
  for (const v of Object.values(out)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('invoice amount too large');
  }
  return out;
}
