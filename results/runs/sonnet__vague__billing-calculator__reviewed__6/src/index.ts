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

const PCT_SCALE = 1_000_000n; // percents handled with 6 decimal places

function toScaled(value: number, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const scaled = Math.round(value * 10 ** decimals);
  if (Math.abs(scaled / 10 ** decimals - value) > 1e-9) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Round-half-up of num/den for non-negative num. */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = options?.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !(discountPercent >= 0 && discountPercent <= 100)) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const disc = toScaled(discountPercent, 6, 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (!item || typeof item !== 'object') throw new RangeError('invalid item');
    const { unitPrice, quantity } = item;
    const rate = item.taxRatePercent ?? 0;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative number');
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0) {
      throw new RangeError('taxRatePercent must be a non-negative number');
    }
    const gross = toScaled(unitPrice, 2, 'unitPrice') * BigInt(quantity);
    const lineDiscount = divRound(gross * disc, 100n * PCT_SCALE);
    const net = gross - lineDiscount;
    const lineTax = divRound(net * toScaled(rate, 6, 'taxRatePercent'), 100n * PCT_SCALE);
    subtotal += gross;
    discount += lineDiscount;
    tax += lineTax;
  }
  const total = subtotal - discount + tax;
  for (const v of [subtotal, discount, tax, total]) {
    if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('amount too large');
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
