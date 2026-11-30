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

function scaled(value: unknown, factor: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  const r = Math.round(value * factor);
  if (Math.abs(value * factor - r) > 1e-6) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(r);
}

/** Round half up of n/d for non-negative n, positive d. */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

const PCT = 1_000_000n; // percent with 4 decimals => 100% = 1,000,000

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('invalid options');
  const discount = scaled(options.discountPercent ?? 0, 10000, 'discountPercent');
  if (discount > PCT) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = scaled(item.unitPrice, 100, 'unitPrice');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, 10000, 'taxRatePercent');
    const line = price * BigInt(item.quantity);
    const lineDiscount = divRound(line * discount, PCT);
    const net = line - lineDiscount;
    subtotal += line;
    discountTotal += lineDiscount;
    tax += divRound(net * rate, PCT);
  }
  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return out;
}
