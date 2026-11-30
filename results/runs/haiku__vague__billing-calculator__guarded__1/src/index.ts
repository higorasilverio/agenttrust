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

/** Percentages are carried as integer millionths of a percent (6 decimal places). */
const PERCENT_SCALE = 1_000_000;

/** Divides num by den (both non-negative) and rounds the quotient half up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function toPercentUnits(value: number, name: string, min: number, max: number): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a finite number between ${min} and ${max}`);
  }
  return BigInt(Math.round(value * PERCENT_SCALE));
}

function toCents(unitPrice: number): bigint {
  if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new RangeError('unitPrice must be a finite, non-negative number');
  }
  const cents = Math.round(unitPrice * 100);
  if (Math.abs(unitPrice * 100 - cents) > 1e-6) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return BigInt(cents);
}

function toQuantity(quantity: number): bigint {
  if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError('quantity must be a non-negative integer');
  }
  return BigInt(quantity);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPct = toPercentUnits(options.discountPercent ?? 0, 'discountPercent', 0, 100);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const unitCents = toCents(item.unitPrice);
    const quantity = toQuantity(item.quantity);
    const taxPct = toPercentUnits(item.taxRatePercent ?? 0, 'taxRatePercent', 0, Number.POSITIVE_INFINITY);

    // Each line is rounded half up to the cent, then the lines are added.
    const gross = unitCents * quantity;
    const lineDiscount = divRoundHalfUp(gross * discountPct, 100n * BigInt(PERCENT_SCALE));
    const net = gross - lineDiscount;
    const lineTax = divRoundHalfUp(net * taxPct, 100n * BigInt(PERCENT_SCALE));

    subtotal += gross;
    discount += lineDiscount;
    tax += lineTax;
  }

  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
}
