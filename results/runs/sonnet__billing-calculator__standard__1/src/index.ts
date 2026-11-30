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

const toHundredths = (x: number): bigint => BigInt(Math.round(x * 100));

/** round-half-up of (n * pct / 10000), where pct is in hundredths of a percent. */
const pctOf = (n: bigint, pct: bigint): bigint => (n * pct + 5000n) / 10000n;

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discPct = toHundredths(discountPercent);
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
    const lineDisc = pctOf(lineSub, discPct);
    const lineTax = pctOf(lineSub - lineDisc, toHundredths(taxRate));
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
