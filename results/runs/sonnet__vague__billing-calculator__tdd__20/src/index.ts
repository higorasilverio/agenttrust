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

/** Percentages are handled as integers scaled by 10^4 (4 decimal places). */
const PCT_SCALE = 10000;
const HUNDRED = BigInt(100 * PCT_SCALE);

/** Integer division rounding half up (non-negative operands). */
function roundDiv(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

/** Returns value * scale as an exact integer, or throws if value has more precision than that. */
function toScaled(value: number, scale: number, name: string, max = Infinity): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be a finite number between 0 and ${max}`);
  }
  const scaled = Math.round(value * scale);
  if (Math.abs(value * scale - scaled) > 1e-6 || !Number.isSafeInteger(scaled)) {
    throw new RangeError(`${name} has too many decimal places or is too large`);
  }
  return BigInt(scaled);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountScaled = toScaled(options.discountPercent ?? 0, PCT_SCALE, 'discountPercent', 100);
  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;
  for (const item of items) {
    if (!Number.isInteger(item.quantity)) throw new RangeError('quantity must be an integer');
    const line = toScaled(item.unitPrice, 100, 'unitPrice') * toScaled(item.quantity, 1, 'quantity');
    const rate = toScaled(item.taxRatePercent ?? 0, PCT_SCALE, 'taxRatePercent');
    const net = roundDiv(line * (HUNDRED - discountScaled), HUNDRED);
    const tax = roundDiv(net * rate, HUNDRED);
    subtotalCents += line;
    discountCents += line - net;
    taxCents += tax;
  }
  const result = {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
  for (const v of Object.values(result)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('invoice amount too large');
  }
  return result;
}
