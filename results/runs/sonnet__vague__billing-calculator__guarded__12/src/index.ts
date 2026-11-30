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

function bad(msg: string): never {
  throw new RangeError(msg);
}

/** Convert a decimal to an integer scaled by 100, requiring at most 2 decimals. */
function scaled100(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) bad(`${name} must be a finite number`);
  const v = value as number;
  const s = Math.round(v * 100);
  if (Math.abs(v * 100 - s) > 1e-6) bad(`${name} has too many decimal places`);
  return s;
}

/** Round-half-up of num/den for non-negative integers. */
function divRound(num: number, den: number): number {
  return Math.floor((2 * num + den) / (2 * den));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) bad('items must be an array');
  const dp = scaled100(options?.discountPercent ?? 0, 'discountPercent');
  if (dp < 0 || dp > 10000) bad('discountPercent must be between 0 and 100');

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    if (item === null || typeof item !== 'object') bad('invalid line item');
    const price = scaled100(item.unitPrice, 'unitPrice');
    if (price < 0) bad('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isInteger(q) || q < 0) bad('quantity must be a non-negative integer');
    const rate = scaled100(item.taxRatePercent ?? 0, 'taxRatePercent');
    if (rate < 0) bad('taxRatePercent must not be negative');

    const line = price * q;
    if (line * 10000 * 2 > Number.MAX_SAFE_INTEGER) bad('amount too large');
    const discounted = divRound(line * (10000 - dp), 10000);
    if (discounted * rate * 2 > Number.MAX_SAFE_INTEGER) bad('amount too large');
    taxCents += divRound(discounted * rate, 10000);
    subtotalCents += line;
    discountCents += line - discounted;
  }
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}
