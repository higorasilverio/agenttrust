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

/** Convert a finite number to an exact integer scaled by 10^decimals, or throw. */
function scaled(value: unknown, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  const factor = 10 ** decimals;
  const s = Math.round(value * factor);
  if (!Number.isSafeInteger(s) || s / factor !== value) {
    throw new RangeError(`${name} has too many decimal places or is too large`);
  }
  return BigInt(s);
}

/** Round-half-up division for non-negative numerator and positive denominator. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

const PCT_SCALE = 10_000n; // percents carry up to 2 decimals => 100 * 100

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  const discountScaled = scaled(options.discountPercent ?? 0, 2, 'discountPercent');
  if (discountScaled > 10_000n) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const priceCents = scaled(item.unitPrice, 2, 'unitPrice');
    if (typeof item.quantity !== 'number' || !Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, 2, 'taxRatePercent');

    const line = priceCents * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(line * discountScaled, PCT_SCALE);
    const net = line - lineDiscount;
    const lineTax = divRoundHalfUp(net * rate, PCT_SCALE);

    subtotal += line;
    discount += lineDiscount;
    tax += lineTax;
  }

  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return out;
}
