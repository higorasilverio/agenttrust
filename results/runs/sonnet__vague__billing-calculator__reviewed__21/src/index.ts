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

/** Converts a number with at most `decimals` decimal places to an exact integer of 10^-decimals units. */
function toScaled(value: unknown, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const factor = 10 ** decimals;
  const scaled = Math.round(value * factor);
  if (scaled / factor !== value) {
    throw new RangeError(`${name} must have at most ${decimals} decimal places`);
  }
  return BigInt(scaled);
}

/** Integer division rounding half up (non-negative operands). */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

const PCT_DEN = 10000n; // percent with 2 decimals => hundredths of a percent

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  const discountPct = toScaled(options.discountPercent ?? 0, 2, 'discountPercent');
  if (discountPct < 0n || discountPct > 10000n) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let net = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toScaled(item.unitPrice, 2, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxPct = toScaled(item.taxRatePercent ?? 0, 2, 'taxRatePercent');
    if (taxPct < 0n) throw new RangeError('taxRatePercent must not be negative');

    const gross = price * BigInt(item.quantity);
    const lineNet = divRoundHalfUp(gross * (PCT_DEN - discountPct), PCT_DEN);
    // Round the line total once from the exact value (discount and tax unrounded);
    // tax is the difference from the discounted net so the fields stay consistent.
    const lineTotal = divRoundHalfUp(gross * (PCT_DEN - discountPct) * (PCT_DEN + taxPct), PCT_DEN * PCT_DEN);
    const lineTax = lineTotal - lineNet;

    subtotal += gross;
    net += lineNet;
    tax += lineTax;
  }

  const result = {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - net),
    taxCents: Number(tax),
    totalCents: Number(net + tax),
  };
  if (!Number.isSafeInteger(result.totalCents) || !Number.isSafeInteger(result.subtotalCents)) {
    throw new RangeError('invoice amount too large');
  }
  return result;
}
