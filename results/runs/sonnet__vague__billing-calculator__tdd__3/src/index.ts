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
  const discountBp = BigInt(toHundredths(options?.discountPercent ?? 0, 'discountPercent', 100));
  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;
  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const base = BigInt(toHundredths(item.unitPrice, 'unitPrice')) * BigInt(item.quantity);
    const net = divRoundHalfUp(base * (10000n - discountBp), 10000n);
    const rateBp = BigInt(toHundredths(item.taxRatePercent ?? 0, 'taxRatePercent', 100));
    subtotalCents += base;
    discountCents += base - net;
    taxCents += divRoundHalfUp(net * rateBp, 10000n);
  }
  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}

/** Converts a value with at most 2 decimals to an exact integer of hundredths. */
function toHundredths(value: number, name: string, max = Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} is out of range`);
  }
  const scaled = Math.round(value * 100);
  if (Math.abs(value * 100 - scaled) > 1e-6) {
    throw new RangeError(`${name} has more than 2 decimal places`);
  }
  return scaled;
}

/** Integer division rounding half up (non-negative operands). */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}
