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

/** Rounds num/den half up (non-negative values). */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options?.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountBp = BigInt(Math.round(discountPercent * 100));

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
    const lineSubtotal = BigInt(Math.round(unitPrice * 100)) * BigInt(quantity);
    const lineDiscount = divRound(lineSubtotal * discountBp, 10000n);
    const taxBp = BigInt(Math.round(taxRate * 100));
    const lineTax = divRound((lineSubtotal - lineDiscount) * taxBp, 10000n);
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
