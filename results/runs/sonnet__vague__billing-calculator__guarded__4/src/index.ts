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

const SCALE = 10_000_000_000n;

function fail(msg: string): never {
  throw new RangeError(msg);
}

/** Exact scaled BigInt (1e-10 resolution) of a finite number. */
function scaled(n: number): bigint {
  const [i, f = ''] = Math.abs(n).toFixed(10).split('.');
  return BigInt(i + f);
}

/** Round half up of num/den for non-negative values. */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) fail('items must be an array');
  if (options === null || typeof options !== 'object') fail('options must be an object');
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    fail('discountPercent must be between 0 and 100');
  }
  const discScaled = scaled(discountPercent);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') fail('invalid line item');
    const { unitPrice, quantity } = item;
    const rate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 1e9) fail('invalid unitPrice');
    const priceCents = Math.round(unitPrice * 100);
    if (Math.abs(priceCents - unitPrice * 100) > 1e-6) fail('unitPrice has more than 2 decimal places');
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1e9) fail('quantity must be a non-negative integer');
    if (!Number.isFinite(rate) || rate < 0 || rate > 1000) fail('invalid taxRatePercent');

    const line = BigInt(priceCents) * BigInt(quantity);
    const lineDiscount = divRound(line * discScaled, 100n * SCALE);
    const lineTax = divRound((line - lineDiscount) * scaled(rate), 100n * SCALE);
    subtotal += line;
    discount += lineDiscount;
    tax += lineTax;
  }
  const total = subtotal - discount + tax;
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) fail('invoice too large');
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
