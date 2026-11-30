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

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = options?.discountPercent ?? 0;
  requireNumber(discountPercent, 'discountPercent', 0, 100);
  const discountScaled = toScaled(discountPercent);
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    requireNumber(item.unitPrice, 'unitPrice', 0, Number.MAX_SAFE_INTEGER / 100);
    if (Math.abs(item.unitPrice * 100 - Math.round(item.unitPrice * 100)) > 1e-6) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    requireNumber(item.quantity, 'quantity', 0, Number.MAX_SAFE_INTEGER);
    if (!Number.isInteger(item.quantity)) throw new RangeError('quantity must be an integer');
    requireNumber(item.taxRatePercent ?? 0, 'taxRatePercent', 0, Infinity);
    const gross = Math.round(item.unitPrice * 100) * item.quantity;
    const discount = percentOf(gross, discountScaled);
    const net = gross - discount;
    subtotalCents += gross;
    discountCents += discount;
    taxCents += percentOf(net, toScaled(item.taxRatePercent ?? 0));
  }
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}

const SCALE = 10000; // percentages are held as integers in 1/10000 of a percent

function toScaled(percent: number): bigint {
  return BigInt(Math.round(percent * SCALE));
}

function requireNumber(value: unknown, name: string, min: number, max: number): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(name + ' must be a finite number between ' + min + ' and ' + max);
  }
}

/** cents * percent / 100, rounded half up, using exact integer math. */
function percentOf(cents: number, scaledPercent: bigint): number {
  const denom = BigInt(100 * SCALE);
  const num = BigInt(cents) * scaledPercent;
  return Number((num * 2n + denom) / (denom * 2n));
}
