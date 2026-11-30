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

const SCALE = 10000; // percentages are handled in 1/10000 of a percent

function scaled(value: number, factor: number, what: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${what} must be a finite number`);
  }
  const x = value * factor;
  const r = Math.round(x);
  if (Math.abs(x - r) > 1e-9 * Math.max(1, Math.abs(x))) {
    throw new RangeError(`${what} has too many decimal places`);
  }
  return BigInt(r);
}

/** Round-half-up division for non-negative values. */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }
  const dS = scaled(options.discountPercent ?? 0, SCALE, 'discountPercent');
  const full = BigInt(100 * SCALE);
  if (dS < 0n || dS > full) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let net = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const price = scaled(item.unitPrice, 100, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, SCALE, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const line = price * BigInt(q);
    const lineNet = divRound(line * (full - dS), full);
    subtotal += line;
    net += lineNet;
    // The line total is rounded once from the exact value; tax is what remains
    // after the rounded discounted amount, so the parts always add up.
    const lineTotal = divRound(line * (full - dS) * (full + rate), full * full);
    tax += lineTotal - lineNet;
  }

  const max = BigInt(Number.MAX_SAFE_INTEGER);
  if (subtotal > max || net + tax > max) throw new RangeError('amount too large');
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - net),
    taxCents: Number(tax),
    totalCents: Number(net + tax),
  };
}
