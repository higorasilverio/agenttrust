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

/** A non-negative percentage as an exact fraction: percent = value / scale. */
type Percent = { value: bigint; scale: bigint };

/** Converts a decimal percent (e.g. 8.25) to an exact integer fraction (825 / 100). */
function toPercent(percent: number): Percent {
  for (let digits = 0; digits <= 10; digits++) {
    const factor = 10 ** digits;
    const value = Math.round(percent * factor);
    if (value / factor === percent) {
      return { value: BigInt(value), scale: BigInt(factor) };
    }
  }
  const factor = 1e10;
  return { value: BigInt(Math.round(percent * factor)), scale: BigInt(factor) };
}

/** Integer division rounding halves up. Requires n >= 0 and d > 0. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be between 0 and 100, got ${discountPercent}`);
  }
  const discount = toPercent(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;
  for (const item of items) {
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError(`unitPrice must be a non-negative finite number, got ${item.unitPrice}`);
    }
    const scaledPrice = item.unitPrice * 100;
    if (Math.abs(scaledPrice - Math.round(scaledPrice)) > 1e-6) {
      throw new RangeError(`unitPrice must have at most 2 decimal places, got ${item.unitPrice}`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`quantity must be a non-negative integer, got ${item.quantity}`);
    }
    const taxRate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(taxRate) || taxRate < 0) {
      throw new RangeError(`taxRatePercent must be a non-negative finite number, got ${taxRate}`);
    }
    const tax = toPercent(taxRate);

    const lineCents = BigInt(Math.round(scaledPrice)) * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(lineCents * discount.value, discount.scale * 100n);
    const taxable = lineCents - lineDiscount;
    const lineTax = divRoundHalfUp(taxable * tax.value, tax.scale * 100n);

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }
  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
