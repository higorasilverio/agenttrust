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

const PCT_DECIMALS = 4;

/** Convert a decimal number to an integer scaled by 10^decimals; throws if it has more precision. */
function scaled(value: unknown, decimals: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const factor = 10 ** decimals;
  const n = Math.round(value * factor);
  if (Math.abs(n / factor - value) > 1e-9 * Math.max(1, Math.abs(value))) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return n;
}

/** Round-half-up of num/den for non-negative bigints. */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = options.discountPercent === undefined ? 0 : options.discountPercent;
  const discScaled = scaled(discount, PCT_DECIMALS, 'discountPercent');
  if (discScaled < 0 || discScaled > 100 * 10 ** PCT_DECIMALS) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const pctDen = BigInt(100 * 10 ** PCT_DECIMALS);

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = scaled(item.unitPrice, 2, 'unitPrice');
    if (price < 0) throw new RangeError('unitPrice must not be negative');
    const qty = item.quantity;
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = item.taxRatePercent === undefined ? 0 : scaled(item.taxRatePercent, PCT_DECIMALS, 'taxRatePercent');
    if (rate < 0) throw new RangeError('taxRatePercent must not be negative');

    const line = BigInt(price) * BigInt(qty);
    const disc = divRound(line * BigInt(discScaled), pctDen);
    const net = line - disc;
    const tax = divRound(net * BigInt(rate), pctDen);
    subtotal += line;
    discountTotal += disc;
    taxTotal += tax;
  }
  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(taxTotal),
    totalCents: Number(subtotal - discountTotal + taxTotal),
  };
  for (const v of Object.values(out)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('amount too large');
  }
  return out;
}
