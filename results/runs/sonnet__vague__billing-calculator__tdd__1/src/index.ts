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

/** Percent values are held as integers in 1/10000 of a percent. */
const PERCENT_DEN = 1_000_000n; // 100% * 10_000 scale

function toScaledPercent(value: number, name: string, max = Infinity): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be a finite number between 0 and ${max}`);
  }
  const scaled = Math.round(value * 10_000);
  if (Math.abs(scaled - value * 10_000) > 1e-6) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** num/den rounded half up (num >= 0, den > 0). */
function divHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discount = toScaledPercent(options?.discountPercent ?? 0, 'discountPercent', 100);

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const { unitPrice, quantity } = item;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative finite number');
    }
    const cents = Math.round(unitPrice * 100);
    if (Math.abs(cents - unitPrice * 100) > 1e-6) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaledPercent(item.taxRatePercent ?? 0, 'taxRatePercent');

    const base = BigInt(cents) * BigInt(quantity);
    const lineDiscount = divHalfUp(base * discount, PERCENT_DEN);
    const net = base - lineDiscount;
    subtotal += base;
    discountTotal += lineDiscount;
    tax += divHalfUp(net * rate, PERCENT_DEN);
  }

  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('invoice too large');
  return out;
}
