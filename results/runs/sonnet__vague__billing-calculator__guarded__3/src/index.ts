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

const SCALE = 10000; // percent values are handled in units of 0.0001%

function toScaled(value: number, factor: number, what: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new RangeError(`${what} must be a finite number`);
  const scaled = value * factor;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6 * Math.max(1, Math.abs(scaled))) {
    throw new RangeError(`${what} has too many decimal places`);
  }
  return BigInt(rounded);
}

/** Divides non-negative n by positive d, rounding half up. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  const discountScaled = toScaled(options.discountPercent ?? 0, SCALE, 'discountPercent');
  const hundredPercent = 100n * BigInt(SCALE);
  if (discountScaled < 0n || discountScaled > hundredPercent) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let net = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const priceCents = toScaled(item.unitPrice, 100, 'unitPrice');
    if (priceCents < 0n) throw new RangeError('unitPrice must not be negative');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rateScaled = toScaled(item.taxRatePercent ?? 0, SCALE, 'taxRatePercent');
    if (rateScaled < 0n) throw new RangeError('taxRatePercent must not be negative');

    const gross = priceCents * BigInt(item.quantity);
    const lineNet = divRoundHalfUp(gross * (hundredPercent - discountScaled), hundredPercent);
    const lineTax = divRoundHalfUp(lineNet * rateScaled, hundredPercent);
    subtotal += gross;
    net += lineNet;
    tax += lineTax;
  }

  const result: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - net),
    taxCents: Number(tax),
    totalCents: Number(net + tax),
  };
  for (const v of Object.values(result)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('invoice amount too large');
  }
  return result;
}
