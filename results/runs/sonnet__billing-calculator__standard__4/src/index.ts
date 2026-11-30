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

const toHundredths = (n: number): bigint => BigInt(Math.round(n * 100));

// value * hundredthsPercent / 10000, rounded half up (non-negative values).
const pct = (value: bigint, hundredths: bigint): bigint => (value * hundredths + 5000n) / 10000n;

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('Invalid discountPercent');
  }
  const dp = toHundredths(discountPercent);
  let sub = 0n;
  let disc = 0n;
  let tax = 0n;
  for (const item of items) {
    const { unitPrice, quantity } = item;
    const rate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new RangeError('Invalid unitPrice');
    if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new RangeError('Invalid quantity');
    if (!Number.isFinite(rate) || rate < 0) throw new RangeError('Invalid taxRatePercent');
    const lineSub = toHundredths(unitPrice) * BigInt(quantity);
    const lineDisc = pct(lineSub, dp);
    const lineTax = pct(lineSub - lineDisc, toHundredths(rate));
    sub += lineSub;
    disc += lineDisc;
    tax += lineTax;
  }
  return {
    subtotalCents: Number(sub),
    discountCents: Number(disc),
    taxCents: Number(tax),
    totalCents: Number(sub - disc + tax),
  };
}
