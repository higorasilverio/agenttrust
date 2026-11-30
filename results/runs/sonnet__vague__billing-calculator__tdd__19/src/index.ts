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

const PPM = 1_000_000n;

/** Percent -> millionths of a unit (8.25% -> 82500), avoiding float math later. */
function percentToPpm(percent: number): bigint {
  return BigInt(Math.round(percent * 10_000));
}

/** cents * ppm / 1e6, rounded half up, using exact integer math. */
function percentOf(cents: number, ppm: bigint): number {
  return Number((BigInt(cents) * ppm + PPM / 2n) / PPM);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountPpm = percentToPpm(discountPercent);
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const { unitPrice, quantity } = item;
    const taxRate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new RangeError('invalid unitPrice');
    const priceCents = Math.round(unitPrice * 100);
    if (Math.abs(priceCents - unitPrice * 100) > 1e-6) {
      throw new RangeError('unitPrice has more than 2 decimal places');
    }
    if (!Number.isInteger(quantity) || quantity < 0) throw new RangeError('invalid quantity');
    if (!Number.isFinite(taxRate) || taxRate < 0) throw new RangeError('invalid taxRatePercent');
    const lineCents = priceCents * quantity;
    const lineDiscount = percentOf(lineCents, discountPpm);
    const net = lineCents - lineDiscount;
    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += percentOf(net, percentToPpm(taxRate));
  }
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}
