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

const bad = (m: string): never => {
  throw new RangeError(m);
};

/** Convert a number to an integer count of 10^-decimals units, or throw. */
function scaled(v: number, decimals: number, what: string): bigint {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return bad(`Invalid ${what}`);
  const f = 10 ** decimals;
  const r = Math.round(v * f);
  if (!Number.isSafeInteger(r) || r / f !== v) return bad(`Too many decimals or too large: ${what}`);
  return BigInt(r);
}

/** Round n/d half up (n >= 0, d > 0). */
function divHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) return bad('items must be an array');
  if (options === null || typeof options !== 'object') return bad('Invalid options');
  const discount = scaled(options.discountPercent ?? 0, 4, 'discountPercent');
  if (discount > 1000000n) return bad('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') return bad('Invalid item');
    const price = scaled(item.unitPrice, 2, 'unitPrice');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      return bad('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    const line = price * BigInt(item.quantity);
    const disc = divHalfUp(line * discount, 1000000n);
    const net = line - disc;
    subtotal += line;
    discountTotal += disc;
    tax += divHalfUp(net * rate, 1000000n);
  }
  const total = subtotal - discountTotal + tax;
  const max = BigInt(Number.MAX_SAFE_INTEGER);
  if (subtotal > max || tax > max || total > max) return bad('Invoice too large');
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
