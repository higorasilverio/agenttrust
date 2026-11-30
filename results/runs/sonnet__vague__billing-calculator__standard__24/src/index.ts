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

function toScaled(value: unknown, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative finite number`);
  }
  const f = 10 ** decimals;
  const scaled = Math.round(value * f);
  if (Math.abs(value * f - scaled) > 1e-6 || !Number.isSafeInteger(scaled)) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Round-half-up of num/den for non-negative bigints. */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discountBp = toScaled(options.discountPercent ?? 0, 4, 'discountPercent');
  if (discountBp > 1000000n) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toScaled(item.unitPrice, 2, 'unitPrice');
    if (typeof item.quantity !== 'number' || !Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rateBp = toScaled(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    const line = price * BigInt(item.quantity);
    const lineDiscount = divRound(line * discountBp, 1000000n);
    const net = line - lineDiscount;
    subtotal += line;
    discount += lineDiscount;
    tax += divRound(net * rateBp, 1000000n);
  }
  const total = subtotal - discount + tax;
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('amount too large');
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
