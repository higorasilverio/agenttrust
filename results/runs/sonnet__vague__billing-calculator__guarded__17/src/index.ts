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

const SCALE = 10000; // 4 decimal places of percent precision

function bad(msg: string): never {
  throw new RangeError(msg);
}

/** Round-half-up of num/den for non-negative bigints. */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function toScaled(value: unknown, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) bad(`Invalid ${name}`);
  return BigInt(Math.round((value as number) * SCALE));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) bad('items must be an array');
  if (options === null || typeof options !== 'object') bad('Invalid options');
  const discount = options.discountPercent ?? 0;
  if (typeof discount !== 'number' || !Number.isFinite(discount) || discount < 0 || discount > 100) {
    bad('Invalid discountPercent');
  }
  const hundred = BigInt(100 * SCALE);
  const keep = hundred - toScaled(discount, 'discountPercent');

  let subtotal = 0n;
  let discounted = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') bad('Invalid item');
    const { unitPrice, quantity } = item;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) bad('Invalid unitPrice');
    const cents = Math.round(unitPrice * 100);
    if (Math.abs(unitPrice * 100 - cents) > 1e-6) bad('unitPrice has more than 2 decimal places');
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) bad('Invalid quantity');
    const rate = toScaled(item.taxRatePercent ?? 0, 'taxRatePercent');

    const line = BigInt(cents) * BigInt(quantity);
    const net = divRound(line * keep, hundred);
    subtotal += line;
    discounted += net;
    tax += divRound(net * rate, hundred);
  }
  const total = discounted + tax;
  if (subtotal > BigInt(Number.MAX_SAFE_INTEGER) || total > BigInt(Number.MAX_SAFE_INTEGER)) {
    bad('Amount too large');
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - discounted),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
