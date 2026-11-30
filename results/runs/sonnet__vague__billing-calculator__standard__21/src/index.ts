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

const SCALE = 1_000_000n; // percent values kept to 6 decimals

function roundDiv(n: bigint, d: bigint): bigint {
  // round half up, n >= 0, d > 0
  return (2n * n + d) / (2n * d);
}

function percentToScaled(v: unknown, name: string): bigint {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) {
    throw new RangeError(`${name} must be a number between 0 and 100`);
  }
  return BigInt(Math.round(v * 1e6));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = percentToScaled(options.discountPercent ?? 0, 'discountPercent');
  const hundred = 100n * SCALE;

  let subtotal = 0n;
  let net = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const { unitPrice, quantity } = item;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative number');
    }
    const cents = Math.round(unitPrice * 100);
    if (Math.abs(unitPrice * 100 - cents) > 1e-6) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = percentToScaled(item.taxRatePercent ?? 0, 'taxRatePercent');
    const line = BigInt(cents) * BigInt(quantity);
    const lineNet = roundDiv(line * (hundred - discount), hundred);
    subtotal += line;
    net += lineNet;
    tax += roundDiv(lineNet * rate, hundred);
  }
  const total = net + tax;
  if (total > BigInt(Number.MAX_SAFE_INTEGER) || subtotal > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('amount too large');
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - net),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
