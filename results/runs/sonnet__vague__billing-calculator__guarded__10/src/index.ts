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

const PCT_SCALE = 1_000_000; // percents are handled with 6 decimal places

function scaled(value: unknown, scale: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const n = Math.round(value * scale);
  if (Math.abs(n / scale - value) > 1e-9 * Math.max(1, Math.abs(value))) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(n);
}

/** Divides a non-negative numerator, rounding half up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  const hundred = BigInt(100 * PCT_SCALE);
  const discount = scaled(options.discountPercent ?? 0, PCT_SCALE, 'discountPercent');
  if (discount < 0n || discount > hundred) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = scaled(item.unitPrice, 100, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, PCT_SCALE, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const line = price * BigInt(item.quantity);
    const discounted = divRoundHalfUp(line * (hundred - discount), hundred);
    subtotal += line;
    discountTotal += line - discounted;
    tax += divRoundHalfUp(discounted * rate, hundred);
  }

  const total = subtotal - discountTotal + tax;
  if (total > BigInt(Number.MAX_SAFE_INTEGER) || subtotal > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('amount too large');
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
