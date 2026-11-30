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

/** Percentages are stored in hundredths of a percent (8.25% -> 825), so 100% is 10000. */
const PERCENT_SCALE = 100;
const PERCENT_BASIS = 100n * BigInt(PERCENT_SCALE);

/** Converts a dollar amount with at most 2 decimals to integer cents. */
function dollarsToCents(dollars: number): bigint {
  if (!Number.isFinite(dollars) || dollars < 0) {
    throw new RangeError(`unitPrice must be a finite, non-negative number: ${dollars}`);
  }
  const scaled = dollars * 100;
  const cents = Math.round(scaled);
  if (Math.abs(scaled - cents) > 1e-9) {
    throw new RangeError(`unitPrice must have at most 2 decimal places: ${dollars}`);
  }
  return BigInt(cents);
}

/** Converts a percentage with at most 2 decimals to integer hundredths of a percent. */
function percentToScaled(percent: number, name: string, min: number, max: number): bigint {
  if (!Number.isFinite(percent) || percent < min || percent > max) {
    throw new RangeError(`${name} must be a finite number from ${min} to ${max}: ${percent}`);
  }
  const scaled = percent * PERCENT_SCALE;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-9) {
    throw new RangeError(`${name} must have at most 2 decimal places: ${percent}`);
  }
  return BigInt(rounded);
}

/** Integer division rounding half up, for non-negative operands. */
function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountBp = percentToScaled(options.discountPercent ?? 0, 'discountPercent', 0, 100);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const unitCents = dollarsToCents(item.unitPrice);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`quantity must be a non-negative integer: ${item.quantity}`);
    }
    const taxBp = percentToScaled(item.taxRatePercent ?? 0, 'taxRatePercent', 0, Infinity);

    const lineSubtotal = unitCents * BigInt(item.quantity);
    const lineDiscount = roundHalfUpDiv(lineSubtotal * discountBp, PERCENT_BASIS);
    const taxable = lineSubtotal - lineDiscount;
    const lineTax = roundHalfUpDiv(taxable * taxBp, PERCENT_BASIS);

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
