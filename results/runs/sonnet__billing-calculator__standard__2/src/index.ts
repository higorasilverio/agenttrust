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

/** Convert a number with at most 2 decimals to an integer count of hundredths. */
function toHundredths(n: number): bigint {
  return BigInt(Math.round(n * 100));
}

/** round-half-up of (value * pct) / 10000 in BigInt (values are non-negative). */
function percentOf(valueCents: bigint, pctHundredths: bigint): bigint {
  return (valueCents * pctHundredths + 5000n) / 10000n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (
    typeof discountPercent !== 'number' ||
    !Number.isFinite(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > 100
  ) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountPct = toHundredths(discountPercent);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const { unitPrice, quantity } = item;
    const taxRate = item.taxRatePercent ?? 0;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative finite number');
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new RangeError('quantity must be a positive integer');
    }
    if (typeof taxRate !== 'number' || !Number.isFinite(taxRate) || taxRate < 0) {
      throw new RangeError('taxRatePercent must be a non-negative finite number');
    }

    const lineSubtotal = toHundredths(unitPrice) * BigInt(quantity);
    const lineDiscount = percentOf(lineSubtotal, discountPct);
    const lineTax = percentOf(lineSubtotal - lineDiscount, toHundredths(taxRate));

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
