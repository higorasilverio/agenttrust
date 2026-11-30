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

const RATE_SCALE = 10_000; // rates/discounts supported to 4 decimal places

function scaled(x: unknown, scale: number, name: string): bigint {
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new RangeError(`${name} must be a finite number`);
  const v = x * scale;
  const r = Math.round(v);
  if (r / scale !== x) throw new RangeError(`${name} has too many decimal places`);
  return BigInt(r);
}

/** Integer division of non-negative a by positive b, rounding half up. */
function divRoundHalfUp(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

/**
 * All math is exact integer math. Per line: gross = price * qty; net = gross after
 * discount, rounded half up to the cent; tax = net * rate, rounded half up to the cent.
 * Totals are sums of the per-line cent values. discountCents = subtotal - net.
 * quantity must be a non-negative integer.
 */
export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = scaled(options.discountPercent === undefined ? 0 : options.discountPercent, RATE_SCALE, 'discountPercent');
  const denom = 100n * BigInt(RATE_SCALE);
  if (discount < 0n || discount > denom) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  let subtotal = 0n;
  let net = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = scaled(item.unitPrice, 100, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, RATE_SCALE, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');
    const gross = price * BigInt(q);
    const lineNet = divRoundHalfUp(gross * (denom - discount), denom);
    const lineTax = divRoundHalfUp(lineNet * rate, denom);
    subtotal += gross;
    net += lineNet;
    tax += lineTax;
  }
  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - net),
    taxCents: Number(tax),
    totalCents: Number(net + tax),
  };
  for (const v of Object.values(out)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('amount too large');
  }
  return out;
}
