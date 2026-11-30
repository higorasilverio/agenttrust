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

const PCT_SCALE = 10000; // percents are handled with up to 4 decimal places

function scaled(value: number, scale: number, name: string): bigint {
  const x = value * scale;
  const r = Math.round(x);
  if (Math.abs(x - r) > 1e-6 * Math.max(1, Math.abs(x) / 1e6)) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(r);
}

/** Round num/den half up (num >= 0, den > 0). */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  const discountPct = options.discountPercent ?? 0;
  if (typeof discountPct !== 'number' || !(discountPct >= 0 && discountPct <= 100)) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = scaled(discountPct, PCT_SCALE, 'discountPercent');
  const den = BigInt(100 * PCT_SCALE);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const { unitPrice, quantity } = item;
    const taxRate = item.taxRatePercent ?? 0;

    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative number');
    }
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    if (typeof taxRate !== 'number' || !Number.isFinite(taxRate) || taxRate < 0) {
      throw new RangeError('taxRatePercent must be a non-negative number');
    }

    const lineCents = scaled(unitPrice, 100, 'unitPrice') * BigInt(quantity);
    const lineDiscount = divRoundHalfUp(lineCents * discountScaled, den);
    const net = lineCents - lineDiscount;
    const lineTax = divRoundHalfUp(net * scaled(taxRate, PCT_SCALE, 'taxRatePercent'), den);

    subtotal += lineCents;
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
