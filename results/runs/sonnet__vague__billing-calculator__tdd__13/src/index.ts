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

const PERCENT_SCALE = 1_000_000; // percent values are held with 6 decimals
const DENOMINATOR = BigInt(PERCENT_SCALE) * 100n;

function toCents(dollars: number): number {
  if (typeof dollars !== 'number' || !Number.isFinite(dollars) || dollars < 0) {
    throw new RangeError('unitPrice must be a non-negative finite number');
  }
  const cents = Math.round(dollars * 100);
  if (Math.abs(dollars * 100 - cents) > 1e-6) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return cents;
}

function toScaledPercent(value: number, name: string, max = Infinity): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} is out of range`);
  }
  return BigInt(Math.round(value * PERCENT_SCALE));
}

/** round(cents * percent / 100), half up, exact. */
function percentOf(cents: bigint, scaledPercent: bigint): bigint {
  return (cents * scaledPercent * 2n + DENOMINATOR) / (DENOMINATOR * 2n);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discount = toScaledPercent(options.discountPercent ?? 0, 'discountPercent', 100);
  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    const quantity = item.quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaledPercent(item.taxRatePercent ?? 0, 'taxRatePercent');
    const base = BigInt(toCents(item.unitPrice)) * BigInt(quantity);
    const lineDiscount = percentOf(base, discount);
    subtotal += base;
    discountTotal += lineDiscount;
    tax += percentOf(base - lineDiscount, rate);
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
}
