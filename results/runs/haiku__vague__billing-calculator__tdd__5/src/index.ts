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

// Percentages are held as integers in millionths of a percent (6 decimal places).
const PERCENT_SCALE = 1_000_000n;
const HUNDRED_PERCENT = 100n * PERCENT_SCALE;

function invalid(message: string): RangeError {
  return new RangeError(message);
}

/** Converts a dollar amount with at most 2 decimals to integer cents. */
function dollarsToCents(value: number, label: string): bigint {
  if (!Number.isFinite(value) || value < 0) {
    throw invalid(`${label} must be a finite number >= 0`);
  }
  const cents = Math.round(value * 100);
  if (Math.abs(value * 100 - cents) > 1e-6) {
    throw invalid(`${label} must have at most 2 decimal places`);
  }
  return BigInt(cents);
}

/** Converts a percentage with at most 6 decimals to integer millionths of a percent. */
function percentToScaled(value: number, label: string, max: number): bigint {
  if (!Number.isFinite(value) || value < 0 || value > max) {
    throw invalid(`${label} must be between 0 and ${max}`);
  }
  const scaled = Math.round(value * 1_000_000);
  if (Math.abs(value * 1_000_000 - scaled) > 1e-3) {
    throw invalid(`${label} must have at most 6 decimal places`);
  }
  return BigInt(scaled);
}

/** Rounds num/den to the nearest integer, ties away from zero. Inputs are non-negative. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw invalid('items must be an array');
  }
  const discountScaled = percentToScaled(
    options.discountPercent ?? 0,
    'discountPercent',
    100,
  );

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw invalid('quantity must be a non-negative integer');
    }
    const unitCents = dollarsToCents(item.unitPrice, 'unitPrice');
    const taxScaled = percentToScaled(item.taxRatePercent ?? 0, 'taxRatePercent', Infinity);

    const lineSubtotal = unitCents * BigInt(item.quantity);
    const lineDiscount = roundHalfUp(lineSubtotal * discountScaled, HUNDRED_PERCENT);
    const discounted = lineSubtotal - lineDiscount;
    const lineTax = roundHalfUp(discounted * taxScaled, HUNDRED_PERCENT);

    subtotal += lineSubtotal;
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
