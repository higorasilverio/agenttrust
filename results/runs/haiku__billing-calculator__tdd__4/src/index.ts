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

/** Percent values are stored as hundredths of a percent (8.25 -> 825), so cents * hundredths / 10000. */
const PERCENT_DIVISOR = 10000n;

/** Dollars (at most 2 decimals) to integer cents, exact for valid input. */
function toCents(dollars: number): bigint {
  return BigInt(Math.round(dollars * 100));
}

/** Percent (at most 2 decimals) to integer hundredths of a percent. */
function toHundredths(percent: number): bigint {
  return BigInt(Math.round(percent * 100));
}

/** num / den for non-negative integers, rounded half up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function assertValidItem(item: LineItem): void {
  const { unitPrice, quantity, taxRatePercent = 0 } = item;
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new RangeError(`unitPrice must be a finite non-negative number, got ${unitPrice}`);
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new RangeError(`quantity must be a positive integer, got ${quantity}`);
  }
  if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
    throw new RangeError(`taxRatePercent must be a finite non-negative number, got ${taxRatePercent}`);
  }
}

function assertValidDiscount(discountPercent: number): void {
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be between 0 and 100, got ${discountPercent}`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  assertValidDiscount(discountPercent);
  for (const item of items) {
    assertValidItem(item);
  }

  const discountRate = toHundredths(discountPercent);
  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const taxRate = toHundredths(item.taxRatePercent ?? 0);
    const lineSubtotal = toCents(item.unitPrice) * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountRate, PERCENT_DIVISOR);
    const lineTax = divRoundHalfUp((lineSubtotal - lineDiscount) * taxRate, PERCENT_DIVISOR);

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
