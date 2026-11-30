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

const PERCENT_SCALE = 10000; // percents are handled with 4 decimal places, as integers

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

function toQuantity(quantity: number): number {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError('quantity must be a non-negative integer');
  }
  return quantity;
}

function toScaledPercent(percent: unknown, name: string, max: number): number {
  if (typeof percent !== 'number' || !Number.isFinite(percent) || percent < 0 || percent > max) {
    throw new RangeError(`${name} must be a number between 0 and ${max}`);
  }
  const scaled = Math.round(percent * PERCENT_SCALE);
  if (Math.abs(percent * PERCENT_SCALE - scaled) > 1e-6) {
    throw new RangeError(`${name} must have at most 4 decimal places`);
  }
  return scaled;
}

/** cents * percent, rounded half up to a whole cent, using exact integer math. */
function percentOf(cents: number, scaledPercent: number): number {
  const denominator = BigInt(100 * PERCENT_SCALE);
  const numerator = BigInt(cents) * BigInt(scaledPercent);
  return Number((numerator * 2n + denominator) / (denominator * 2n));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  const discountPct = toScaledPercent(options?.discountPercent ?? 0, 'discountPercent', 100);

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const lineCents = toCents(item.unitPrice) * toQuantity(item.quantity);
    const taxPct = toScaledPercent(item.taxRatePercent ?? 0, 'taxRatePercent', Infinity);
    const lineDiscount = percentOf(lineCents, discountPct);
    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += percentOf(lineCents - lineDiscount, taxPct);
  }
  return {
    subtotalCents,
    discountCents,
    taxCents,
    totalCents: subtotalCents - discountCents + taxCents,
  };
}
