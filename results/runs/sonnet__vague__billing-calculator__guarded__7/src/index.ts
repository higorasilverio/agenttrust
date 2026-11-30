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

const SCALE = 10000; // percentages are handled as integers in units of 0.0001%

function toScaled(value: unknown, factor: number, name: string, min: number, max: number): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a finite number between ${min} and ${max}`);
  }
  const exact = value * factor;
  const scaled = Math.round(exact);
  if (Math.abs(exact - scaled) > 1e-6) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Integer division rounding half up (non-negative operands). */
function divHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = toScaled(options.discountPercent ?? 0, SCALE, 'discountPercent', 0, 100);

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toScaled(item.unitPrice, 100, 'unitPrice', 0, Number.MAX_SAFE_INTEGER / 100);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaled(item.taxRatePercent ?? 0, SCALE, 'taxRatePercent', 0, 1000);

    const line = price * BigInt(item.quantity);
    const lineDiscount = divHalfUp(line * discount, 100n * BigInt(SCALE));
    const net = line - lineDiscount;
    subtotal += line;
    discountTotal += lineDiscount;
    tax += divHalfUp(net * rate, 100n * BigInt(SCALE));
  }

  const total = subtotal - discountTotal + tax;
  for (const v of [subtotal, discountTotal, tax, total]) {
    if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('amount too large');
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
