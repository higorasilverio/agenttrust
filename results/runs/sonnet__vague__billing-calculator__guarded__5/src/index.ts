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

/** Percent -> integer ten-thousandths of a percent (max 4 decimals). */
function percentToScaled(value: number | undefined, name: string, max: number): bigint {
  const v = value === undefined ? 0 : value;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) bad(`${name} out of range`);
  const scaled = Math.round(v * 10000);
  if (Math.abs(scaled / 10000 - v) > 1e-9) bad(`${name} has too many decimals`);
  return BigInt(scaled);
}

/** Round half up of n/d for non-negative bigints. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) bad('items must be an array');
  if (options === null || typeof options !== 'object') bad('options must be an object');
  const discount = percentToScaled(options.discountPercent, 'discountPercent', 100);

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') bad('invalid line item');
    const { unitPrice, quantity } = item;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) bad('invalid unitPrice');
    const priceCents = Math.round(unitPrice * 100);
    if (Math.abs(priceCents / 100 - unitPrice) > 1e-9) bad('unitPrice has more than 2 decimals');
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) bad('invalid quantity');
    const rate = percentToScaled(item.taxRatePercent, 'taxRatePercent', 1000000);

    const line = BigInt(priceCents) * BigInt(quantity);
    const lineDiscount = divRoundHalfUp(line * discount, 1000000n);
    const net = line - lineDiscount;
    subtotal += line;
    discountTotal += lineDiscount;
    tax += divRoundHalfUp(net * rate, 1000000n);
  }

  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) bad('amount too large');
  return out;
}
