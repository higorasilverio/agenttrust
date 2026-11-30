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

const PCT_SCALE = 1_000_000n; // percents are handled with 6 decimal places

/** Converts a finite number to a BigInt scaled by 10^decimals, using its decimal representation. */
function toScaled(value: number, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e15) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const fixed = value.toFixed(decimals + 4); // enough digits to detect excess precision
  const [intPart, frac = ''] = fixed.split('.');
  const extra = frac.slice(decimals);
  if (/[1-9]/.test(extra)) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(intPart + frac.slice(0, decimals));
}

/** Round-half-up division for non-negative numerator and positive denominator. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/**
 * Per line (all in integer cents, exact):
 *   gross    = unitPriceCents * quantity
 *   discount = round half up(gross * discountPercent / 100)
 *   tax      = round half up((gross - discount) * taxRatePercent / 100)
 * Invoice totals are the sums of the lines.
 * Throws RangeError on invalid input (negative/non-finite values, non-integer
 * quantity, price with more than 2 decimals, percent out of range or with
 * more than 6 decimals).
 */
export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountScaled = toScaled(options?.discountPercent ?? 0, 6, 'discountPercent');
  if (discountScaled < 0n || discountScaled > 100n * PCT_SCALE) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const priceCents = toScaled(item.unitPrice, 2, 'unitPrice');
    if (priceCents < 0n) throw new RangeError('unitPrice must not be negative');
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rateScaled = toScaled(item.taxRatePercent ?? 0, 6, 'taxRatePercent');
    if (rateScaled < 0n) throw new RangeError('taxRatePercent must not be negative');

    const gross = priceCents * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(gross * discountScaled, 100n * PCT_SCALE);
    const lineTax = divRoundHalfUp((gross - lineDiscount) * rateScaled, 100n * PCT_SCALE);
    subtotal += gross;
    discount += lineDiscount;
    tax += lineTax;
  }

  const total = subtotal - discount + tax;
  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return out;
}
