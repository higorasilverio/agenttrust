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
  const discountUnits = percentToUnits(options?.discountPercent ?? 0, 100, 'discountPercent');

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const unitCents = toCents(item?.unitPrice);
    const qty = item?.quantity;
    if (!Number.isSafeInteger(qty) || qty < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxUnits = percentToUnits(item.taxRatePercent ?? 0, Infinity, 'taxRatePercent');

    const lineCents = unitCents * qty;
    const lineDiscount = roundedShare(lineCents, discountUnits);
    const lineTax = roundedShare(lineCents - lineDiscount, taxUnits);
    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }
  const totalCents = subtotalCents - discountCents + taxCents;
  if (![subtotalCents, discountCents, taxCents, totalCents].every(Number.isSafeInteger)) {
    throw new RangeError('invoice amount too large');
  }
  return { subtotalCents, discountCents, taxCents, totalCents };
}

// A percent is stored as integer units of 0.0001%; share = cents * units / 1e6.
const SHARE_SCALE = 1_000_000n;

/** Dollars (max 2 decimals) to integer cents. */
function toCents(price: unknown): number {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    throw new RangeError('unitPrice must be a non-negative finite number');
  }
  const cents = Math.round(price * 100);
  if (Math.abs(price * 100 - cents) > 1e-6 || !Number.isSafeInteger(cents)) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return cents;
}

/** Percent to integer units of 0.0001% (supports up to 4 decimals). */
function percentToUnits(pct: unknown, max: number, name: string): bigint {
  if (typeof pct !== 'number' || !Number.isFinite(pct) || pct < 0 || pct > max) {
    throw new RangeError(name + ' is out of range');
  }
  return BigInt(Math.round(pct * 10_000));
}

/** cents * percent / 100, rounded half up, using exact integer math. */
function roundedShare(cents: number, units: bigint): number {
  return Number((BigInt(cents) * units + SHARE_SCALE / 2n) / SHARE_SCALE);
}
