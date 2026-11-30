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

const PERCENT_SCALE = 10_000; // percents are handled exactly up to 4 decimal places

function fail(message: string): never {
  throw new RangeError(message);
}

function safe(n: number, what: string): number {
  return Number.isSafeInteger(n) ? n : fail(`${what} is too large`);
}

/** Converts a decimal with at most `decimals` places to an exact integer of 10^-decimals units. */
function toScaledInt(value: unknown, decimals: number, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    fail(`${what} must be a non-negative number`);
  }
  const scale = 10 ** decimals;
  const scaled = Math.round(value * scale);
  if (Math.abs(value * scale - scaled) > 1e-6) fail(`${what} has too many decimal places`);
  return safe(scaled, what);
}

/** cents * percent, rounded half up, using integer math only. */
function percentOfRoundHalfUp(cents: number, percentScaled: number): number {
  const twice = safe(cents * percentScaled * 2, 'amount');
  return Math.floor((twice + PERCENT_SCALE * 100) / (PERCENT_SCALE * 200));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) fail('items must be an array');
  const discountScaled = toScaledInt(options?.discountPercent ?? 0, 4, 'discountPercent');
  if (discountScaled > 100 * PERCENT_SCALE) fail('discountPercent must be between 0 and 100');

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const priceCents = toScaledInt(item?.unitPrice, 2, 'unitPrice');
    const quantity = item.quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 0) fail('quantity must be a non-negative integer');
    const taxScaled = toScaledInt(item.taxRatePercent ?? 0, 4, 'taxRatePercent');

    const lineCents = safe(priceCents * quantity, 'line amount');
    const lineDiscount = percentOfRoundHalfUp(lineCents, discountScaled);
    subtotalCents = safe(subtotalCents + lineCents, 'subtotal');
    discountCents += lineDiscount;
    taxCents = safe(taxCents + percentOfRoundHalfUp(lineCents - lineDiscount, taxScaled), 'tax');
  }
  const totalCents = safe(subtotalCents - discountCents + taxCents, 'total');
  return { subtotalCents, discountCents, taxCents, totalCents };
}
