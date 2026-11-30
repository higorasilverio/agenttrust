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

const SCALE = 8;
const ONE_HUNDRED = 100n * 10n ** BigInt(SCALE);

function fail(msg: string): never {
  throw new RangeError(msg);
}

/** Percent -> integer scaled by 1e8 (exact for up to 8 decimals). */
function scalePercent(v: unknown, name: string, max: number): bigint {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) fail(`Invalid ${name}`);
  const fixed = v.toFixed(SCALE);
  if (fixed.includes('e')) fail(`Invalid ${name}`); // toFixed uses exponent form for >= 1e21
  if (Math.abs(Number(fixed) - v) > 1e-12) fail(`Invalid ${name}`);
  return BigInt(fixed.replace('.', ''));
}

function roundHalfUpDiv(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d); // n >= 0
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) fail('items must be an array');
  if (options === null || typeof options !== 'object') fail('Invalid options');
  const discount = scalePercent(options.discountPercent ?? 0, 'discountPercent', 100);
  let subtotal = 0n;
  let discounted = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') fail('Invalid item');
    const { unitPrice, quantity } = item;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) fail('Invalid unitPrice');
    const cents = Math.round(unitPrice * 100);
    if (Math.abs(unitPrice * 100 - cents) > 1e-6) fail('unitPrice has more than 2 decimal places');
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) fail('Invalid quantity');
    const rate = scalePercent(item.taxRatePercent ?? 0, 'taxRatePercent', Infinity);
    const lineSub = BigInt(cents) * BigInt(quantity);
    const lineNet = roundHalfUpDiv(lineSub * (ONE_HUNDRED - discount), ONE_HUNDRED);
    subtotal += lineSub;
    discounted += lineNet;
    tax += roundHalfUpDiv(lineNet * rate, ONE_HUNDRED);
  }
  const total = discounted + tax;
  if (total > BigInt(Number.MAX_SAFE_INTEGER) || subtotal > BigInt(Number.MAX_SAFE_INTEGER)) fail('Amount too large');
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - discounted),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
