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

/** Percent expressed in hundredths of a percent (8.25 -> 825). */
const PERCENT_SCALE = 10000n; // 100 (percent) * 100 (hundredths)

/** Dollars to integer cents. Inputs have at most 2 decimals, so rounding to nearest is exact. */
function dollarsToCents(dollars: number): bigint {
  return BigInt(Math.round(dollars * 100));
}

/** Percent to integer hundredths of a percent. */
function percentToHundredths(percent: number): bigint {
  return BigInt(Math.round(percent * 100));
}

/** Rounds numerator/denominator (both non-negative) to nearest integer, halves go up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function assertValidItem(item: LineItem): void {
  if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
    throw new RangeError(`unitPrice must be a finite non-negative number, got ${item.unitPrice}`);
  }
  if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
    throw new RangeError(`quantity must be a positive integer, got ${item.quantity}`);
  }
  const tax = item.taxRatePercent ?? 0;
  if (!Number.isFinite(tax) || tax < 0) {
    throw new RangeError(`taxRatePercent must be a finite non-negative number, got ${tax}`);
  }
}

function assertValidOptions(options: InvoiceOptions): void {
  const discount = options.discountPercent ?? 0;
  if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
    throw new RangeError(`discountPercent must be between 0 and 100, got ${discount}`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  assertValidOptions(options);
  items.forEach(assertValidItem);

  const discountHundredths = percentToHundredths(options.discountPercent ?? 0);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const lineSubtotal = dollarsToCents(item.unitPrice) * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountHundredths, PERCENT_SCALE);
    const taxable = lineSubtotal - lineDiscount;
    const lineTax = divRoundHalfUp(
      taxable * percentToHundredths(item.taxRatePercent ?? 0),
      PERCENT_SCALE,
    );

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
