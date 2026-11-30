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
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = percentToScaled(discountPercent);

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const unitCents = priceToCents(item?.unitPrice);
    const quantity = item?.quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxRate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(taxRate) || taxRate < 0) {
      throw new RangeError('taxRatePercent must be a non-negative number');
    }

    const lineCents = unitCents * quantity;
    const lineDiscount = applyPercent(lineCents, discountScaled);
    const lineTax = applyPercent(lineCents - lineDiscount, percentToScaled(taxRate));
    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}

/** Percent values are handled as integers in units of 0.0001%. */
const PERCENT_SCALE = 10_000;

function percentToScaled(percent: number): number {
  return Math.round(percent * PERCENT_SCALE);
}

/** cents * percent, rounded half up, using integer math only. */
function applyPercent(cents: number, scaledPercent: number): number {
  const denominator = BigInt(PERCENT_SCALE) * 100n;
  const numerator = BigInt(cents) * BigInt(scaledPercent);
  return Number((2n * numerator + denominator) / (2n * denominator));
}

function priceToCents(price: unknown): number {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    throw new RangeError('unitPrice must be a non-negative number');
  }
  const cents = Math.round(price * 100);
  if (Math.abs(cents / 100 - price) > 1e-9) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return cents;
}
