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

/** Scale a number to integer units of 10^-decimals; throws if it has more precision. */
function scaled(x: unknown, decimals: number, name: string): bigint {
  if (typeof x !== 'number' || !Number.isFinite(x)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const factor = 10 ** decimals;
  const n = Math.round(x * factor);
  if (Math.abs(n / factor - x) > 1e-9 || !Number.isSafeInteger(n)) {
    throw new RangeError(`${name} has too many decimal places or is too large`);
  }
  return BigInt(n);
}

/** Round half up of num/den for non-negative num, positive den. */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

const PCT = 1_000_000n; // 100% with 4 decimal places of percent

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }
  const discount = scaled(options.discountPercent ?? 0, 4, 'discountPercent');
  if (discount < 0n || discount > PCT) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const price = scaled(item.unitPrice, 2, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const gross = price * BigInt(q);
    const net = divRound(gross * (PCT - discount), PCT);
    subtotal += gross;
    discountTotal += gross - net;
    tax += divRound(net * rate, PCT);
  }

  const total = subtotal - discountTotal + tax;
  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
  if (!Number.isSafeInteger(out.totalCents) || !Number.isSafeInteger(out.subtotalCents)) {
    throw new RangeError('invoice amount too large');
  }
  return out;
}
