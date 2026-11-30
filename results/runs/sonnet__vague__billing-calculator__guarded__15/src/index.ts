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
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** Percent -> integer units of 1/10000 of a percent (up to 4 decimals). */
function scalePercent(value: number, name: string): bigint {
  const scaled = Math.round(value * 10000);
  if (Math.abs(value * 10000 - scaled) > 1e-6) {
    throw new RangeError(`${name} has more than 4 decimal places`);
  }
  return BigInt(scaled);
}

const PERCENT_DEN = 1_000_000n; // 100 * 10000

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = options?.discountPercent ?? 0;
  if (
    typeof discountPercent !== 'number' ||
    !Number.isFinite(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > 100
  ) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = scalePercent(discountPercent, 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const { unitPrice, quantity } = item;
    const rate = item.taxRatePercent ?? 0;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative number');
    }
    const priceCents = Math.round(unitPrice * 100);
    if (Math.abs(unitPrice * 100 - priceCents) > 1e-6) {
      throw new RangeError('unitPrice has more than 2 decimal places');
    }
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0) {
      throw new RangeError('taxRatePercent must be a non-negative number');
    }

    const line = BigInt(priceCents) * BigInt(quantity);
    const lineDiscount = divRoundHalfUp(line * discountScaled, PERCENT_DEN);
    const lineTax = divRoundHalfUp((line - lineDiscount) * scalePercent(rate, 'taxRatePercent'), PERCENT_DEN);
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
  for (const v of Object.values(out)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('invoice amount too large');
  }
  return out;
}
