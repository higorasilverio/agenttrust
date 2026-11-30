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

function fail(msg: string): never {
  throw new RangeError(msg);
}

const SCALE = 1_000_000n; // percent values are handled with 6 decimal digits

function toScaledPercent(value: unknown, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    fail(`${name} must be a non-negative finite number`);
  }
  return BigInt(Math.round(value * 1_000_000));
}

/** round-half-up of amount * percent / 100 (percent given scaled), non-negative values only */
function percentOf(amountCents: bigint, scaledPercent: bigint): bigint {
  const d = 100n * SCALE;
  return (amountCents * scaledPercent * 2n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) fail('items must be an array');
  const discountRaw = options?.discountPercent ?? 0;
  const discount = toScaledPercent(discountRaw, 'discountPercent');
  if (discountRaw > 100) fail('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') fail('invalid line item');
    const { unitPrice, quantity } = item;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) fail('invalid unitPrice');
    const cents = Math.round(unitPrice * 100);
    if (Math.abs(unitPrice * 100 - cents) > 1e-6) fail('unitPrice has more than 2 decimal places');
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) fail('invalid quantity');
    const rate = toScaledPercent(item.taxRatePercent ?? 0, 'taxRatePercent');

    const line = BigInt(cents) * BigInt(quantity);
    const lineDiscount = percentOf(line, discount);
    subtotal += line;
    discountTotal += lineDiscount;
    tax += percentOf(line - lineDiscount, rate);
  }

  const result = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
  if (!Number.isSafeInteger(result.totalCents) || !Number.isSafeInteger(result.subtotalCents)) fail('amount too large');
  return result;
}
