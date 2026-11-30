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

/**
 * Per line: gross = price * qty; discount = round(gross * d%); net = gross - discount;
 * tax = round(net * rate%). Rounding is half up, all arithmetic is exact (BigInt).
 * Quantity must be a non-negative integer; percentages may have up to 4 decimals.
 */
export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('invalid options');
  const discountScaled = scale(options.discountPercent ?? 0, 4, 'discountPercent');
  if (discountScaled < 0n || discountScaled > 1_000_000n) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const price = scale(item.unitPrice, 2, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scale(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const gross = price * BigInt(q);
    const lineDiscount = divRoundHalfUp(gross * discountScaled, 1_000_000n);
    const net = gross - lineDiscount;
    const lineTax = divRoundHalfUp(net * rate, 1_000_000n);
    subtotal += gross;
    discount += lineDiscount;
    tax += lineTax;
  }
  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  for (const v of Object.values(out)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('amount too large');
  }
  return out;
}

/** Converts a finite number to an integer scaled by 10^decimals; throws if it has more decimals. */
function scale(value: unknown, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const scaled = Math.round(value * 10 ** decimals);
  if (!Number.isSafeInteger(scaled)) throw new RangeError(`${name} is too large`);
  // Compare via the shortest decimal repr, which avoids float noise like 1.15*100.
  if (Number((scaled / 10 ** decimals).toFixed(decimals)) !== value) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Half-up division for non-negative numerator. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}
