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

/** Percentages are handled as integers scaled by 10^4 (4 decimal places). */
const PERCENT_SCALE = 10000n;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function toScaledPercent(percent: number): bigint {
  return BigInt(Math.round(percent * 10000));
}

/** cents * scaledPercent / (100 * scale), rounded half up, exact. */
function percentOf(cents: number, scaledPercent: bigint): number {
  const denom = PERCENT_SCALE * 100n;
  return Number((BigInt(cents) * scaledPercent * 2n + denom) / (denom * 2n));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = options?.discountPercent ?? 0;
  if (!isFiniteNumber(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = toScaledPercent(discountPercent);
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const { unitPrice, quantity, taxRatePercent = 0 } = item;
    if (!isFiniteNumber(unitPrice) || unitPrice < 0) throw new RangeError('invalid unitPrice');
    const priceCents = Math.round(unitPrice * 100);
    if (Math.abs(priceCents / 100 - unitPrice) > 1e-9) throw new RangeError('unitPrice has more than 2 decimals');
    if (!Number.isSafeInteger(quantity) || quantity < 0) throw new RangeError('invalid quantity');
    if (!isFiniteNumber(taxRatePercent) || taxRatePercent < 0) throw new RangeError('invalid taxRatePercent');
    const line = priceCents * quantity;
    if (!Number.isSafeInteger(line)) throw new RangeError('line total too large');
    const discounted = percentOf(line, PERCENT_SCALE * 100n - discountScaled);
    const tax = percentOf(discounted, toScaledPercent(taxRatePercent));
    subtotalCents += line;
    discountCents += line - discounted;
    taxCents += tax;
  }
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}
