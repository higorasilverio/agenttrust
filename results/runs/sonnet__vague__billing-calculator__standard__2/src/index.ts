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

const SCALE = 10000n; // percent values keep up to 4 decimal places

function percentToScaled(value: number, name: string, max: number): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be a number between 0 and ${max}`);
  }
  const scaled = Math.round(value * 10000);
  if (Math.abs(value * 10000 - scaled) > 1e-6) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Integer division rounding half up (non-negative operands). */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discount = percentToScaled(options?.discountPercent ?? 0, 'discountPercent', 100);
  const full = 100n * SCALE;

  let subtotal = 0n;
  let discounted = 0n;
  let tax = 0n;

  for (const item of items) {
    if (!item || typeof item !== 'object') throw new RangeError('invalid line item');
    const { unitPrice, quantity } = item;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative number');
    }
    const cents = Math.round(unitPrice * 100);
    if (Math.abs(unitPrice * 100 - cents) > 1e-6) {
      throw new RangeError('unitPrice has more than 2 decimal places');
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = percentToScaled(item.taxRatePercent ?? 0, 'taxRatePercent', 1000);

    const line = BigInt(cents) * BigInt(quantity);
    const net = divRound(line * (full - discount), full);
    subtotal += line;
    discounted += net;
    tax += divRound(net * rate, full);
  }

  const result = {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - discounted),
    taxCents: Number(tax),
    totalCents: Number(discounted + tax),
  };
  for (const v of Object.values(result)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('amount too large');
  }
  return result;
}
