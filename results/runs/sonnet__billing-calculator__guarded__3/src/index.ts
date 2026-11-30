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

/** Round num/den half up (num >= 0, den > 0). */
const divHalfUp = (num: bigint, den: bigint): bigint => (2n * num + den) / (2n * den);

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountRate = toHundredths(discountPercent);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const { unitPrice, quantity } = item;
    const taxRatePercent = item.taxRatePercent ?? 0;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new RangeError('invalid unitPrice');
    if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new RangeError('invalid quantity');
    if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) throw new RangeError('invalid taxRatePercent');

    const lineSubtotal = toHundredths(unitPrice) * BigInt(quantity);
    const lineDiscount = divHalfUp(lineSubtotal * discountRate, 10000n);
    const lineTax = divHalfUp((lineSubtotal - lineDiscount) * toHundredths(taxRatePercent), 10000n);

    subtotal += lineSubtotal;
    discount += lineDiscount;
    tax += lineTax;
  }

  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
}
