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

const PCT_SCALE = 10000; // percents keep up to 4 decimal places
const PCT_DENOM = 100 * PCT_SCALE;

function toScaled(value: number, scale: number, what: string): number {
  const scaled = Math.round(value * scale);
  if (Math.abs(value * scale - scaled) > 1e-6) {
    throw new RangeError(`${what} has too many decimal places`);
  }
  return scaled;
}

/** round(n * p / d) half up, for non-negative integers. */
function mulDivHalfUp(n: number, p: number, d: number): number {
  return Math.floor((2 * n * p + d) / (2 * d));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = options?.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = toScaled(discountPercent, PCT_SCALE, 'discountPercent');

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;

  for (const item of items) {
    const { unitPrice, quantity, taxRatePercent = 0 } = item ?? ({} as LineItem);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new RangeError('invalid unitPrice');
    if (!Number.isSafeInteger(quantity) || quantity < 0) throw new RangeError('invalid quantity');
    if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) throw new RangeError('invalid taxRatePercent');

    const priceCents = toScaled(unitPrice, 100, 'unitPrice');
    const taxScaled = toScaled(taxRatePercent, PCT_SCALE, 'taxRatePercent');

    const lineCents = priceCents * quantity;
    if (!Number.isSafeInteger(lineCents * PCT_DENOM * 2)) throw new RangeError('amount too large');

    const lineDiscount = mulDivHalfUp(lineCents, discountScaled, PCT_DENOM);
    const lineTax = mulDivHalfUp(lineCents - lineDiscount, taxScaled, PCT_DENOM);

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}
