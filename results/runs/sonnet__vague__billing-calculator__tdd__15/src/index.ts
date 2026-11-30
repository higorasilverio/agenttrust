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

/** Percentages are handled as integers in units of 1/10000 of a percent. */
const PERCENT_SCALE = 10_000;
/** value * percent / 100, i.e. value * scaled / (100 * PERCENT_SCALE). */
const PERCENT_DIVISOR = 100n * BigInt(PERCENT_SCALE);

/** Round-half-up of (num / den) for non-negative BigInts. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function percentOf(cents: bigint, scaledPercent: bigint): bigint {
  return divRoundHalfUp(cents * scaledPercent, PERCENT_DIVISOR);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = decimalToScaled(discountPercent, PERCENT_SCALE, 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const { unitPrice, quantity } = item;
    const rate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative number');
    }
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    if (!Number.isFinite(rate) || rate < 0) {
      throw new RangeError('taxRatePercent must be a non-negative number');
    }
    const priceCents = decimalToScaled(unitPrice, 100, 'unitPrice');
    const rateScaled = decimalToScaled(rate, PERCENT_SCALE, 'taxRatePercent');

    const lineCents = BigInt(priceCents) * BigInt(quantity);
    const lineDiscount = percentOf(lineCents, BigInt(discountScaled));
    const lineTax = percentOf(lineCents - lineDiscount, BigInt(rateScaled));

    subtotal += lineCents;
    discount += lineDiscount;
    tax += lineTax;
  }

  const total = subtotal - discount + tax;
  return {
    subtotalCents: toSafeNumber(subtotal),
    discountCents: toSafeNumber(discount),
    taxCents: toSafeNumber(tax),
    totalCents: toSafeNumber(total),
  };
}

function toSafeNumber(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('invoice amount is too large');
  }
  return Number(value);
}

/** Convert a decimal to an integer in 1/scale units; throws if it has more precision. */
function decimalToScaled(value: number, scale: number, name: string): number {
  const scaled = Math.round(value * scale);
  if (Math.abs(value * scale - scaled) > 1e-6 * Math.max(1, Math.abs(scaled))) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return scaled;
}
