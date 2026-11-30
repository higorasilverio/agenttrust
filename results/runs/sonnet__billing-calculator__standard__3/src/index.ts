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

const toHundredths = (v: number): bigint => BigInt(Math.round(v * 100));

/** value * pct(hundredths of a percent) / 10000, rounded half up. */
function percentOf(value: bigint, pctHundredths: bigint): bigint {
  const d = 10000n;
  return (value * pctHundredths * 2n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discRate = toHundredths(discountPercent);
  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    const { unitPrice, quantity } = item;
    const taxRate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative finite number');
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new RangeError('quantity must be a positive integer');
    }
    if (!Number.isFinite(taxRate) || taxRate < 0) {
      throw new RangeError('taxRatePercent must be a non-negative finite number');
    }
    const lineSub = toHundredths(unitPrice) * BigInt(quantity);
    const lineDisc = percentOf(lineSub, discRate);
    const lineTax = percentOf(lineSub - lineDisc, toHundredths(taxRate));
    subtotal += lineSub;
    discount += lineDisc;
    tax += lineTax;
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
}
