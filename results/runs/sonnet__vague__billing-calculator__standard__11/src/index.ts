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

const PCT_SCALE = 1_000_000n; // percents are handled with 6 decimal places
const PCT_DIV = 100n * PCT_SCALE;

function pctToScaled(value: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  return BigInt(Math.round(value * 1_000_000));
}

/** Exact round-half-up of cents * percent / 100 (non-negative inputs). */
function percentOf(cents: number, scaledPct: bigint): number {
  return Number((BigInt(cents) * scaledPct + PCT_DIV / 2n) / PCT_DIV);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }
  const discount = pctToScaled(options.discountPercent ?? 0, 'discountPercent');
  if (discount < 0n || discount > 100n * PCT_SCALE) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const { unitPrice, quantity } = item;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative finite number');
    }
    const priceCents = Math.round(unitPrice * 100);
    if (Math.abs(unitPrice * 100 - priceCents) > 1e-6) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = pctToScaled(item.taxRatePercent ?? 0, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const lineCents = priceCents * quantity;
    if (!Number.isSafeInteger(lineCents)) throw new RangeError('amount too large');
    const lineDiscount = percentOf(lineCents, discount);
    const lineTax = percentOf(lineCents - lineDiscount, rate);
    if (!Number.isSafeInteger(lineTax)) throw new RangeError('amount too large');
    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;
  if (![subtotalCents, taxCents, totalCents].every(Number.isSafeInteger)) {
    throw new RangeError('amount too large');
  }
  return { subtotalCents, discountCents, taxCents, totalCents };
}
