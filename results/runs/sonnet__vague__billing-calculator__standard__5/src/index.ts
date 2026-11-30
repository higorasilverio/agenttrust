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

function scaled(n: unknown, decimals: number, name: string): bigint {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
    throw new RangeError(`${name} must be a non-negative finite number`);
  }
  const f = 10 ** decimals;
  const r = Math.round(n * f);
  if (Math.abs(n * f - r) > 1e-6 || !Number.isSafeInteger(r)) {
    throw new RangeError(`${name} has too many decimal places or is too large`);
  }
  return BigInt(r);
}

/** Round half up for non-negative n / d. */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('invalid options');
  const discount = scaled(options.discountPercent ?? 0, 4, 'discountPercent');
  if (discount > 1000000n) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const price = scaled(item.unitPrice, 2, 'unitPrice'); // cents
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    const line = price * BigInt(item.quantity);
    const lineDiscount = divRound(line * discount, 1000000n);
    const net = line - lineDiscount;
    subtotal += line;
    discountTotal += lineDiscount;
    tax += divRound(net * rate, 1000000n);
  }
  const total = subtotal - discountTotal + tax;
  const out = [subtotal, discountTotal, tax, total].map(Number);
  if (!out.every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return { subtotalCents: out[0], discountCents: out[1], taxCents: out[2], totalCents: out[3] };
}
