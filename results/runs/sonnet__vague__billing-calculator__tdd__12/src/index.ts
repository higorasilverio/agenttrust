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

const PCT_DENOM = 100_000_000n; // percent scaled by 1e6, then / 100

/** Round-half-up of amountCents * pct / 100, in exact integer math. */
function percentOf(amountCents: bigint, pct: number): bigint {
  const scaled = BigInt(Math.round(pct * 1_000_000));
  return (amountCents * scaled * 2n + PCT_DENOM) / (PCT_DENOM * 2n);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    const { unitPrice, quantity, taxRatePercent = 0 } = item;
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || Math.abs(unitPrice * 100 - Math.round(unitPrice * 100)) > 1e-6) {
      throw new RangeError('unitPrice must be a non-negative amount with at most 2 decimals');
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
      throw new RangeError('taxRatePercent must be a non-negative number');
    }
    const line = BigInt(Math.round(unitPrice * 100)) * BigInt(quantity);
    const lineDiscount = percentOf(line, discountPercent);
    const lineTax = percentOf(line - lineDiscount, taxRatePercent);
    subtotal += line;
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
