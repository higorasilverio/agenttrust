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

/** Divide a non-negative BigInt by 10000 and round half up. */
function divRoundHalfUp10000(numerator: bigint): bigint {
  return (numerator + 5000n) / 10000n;
}

/** Convert a dollar amount with at most 2 decimals to integer cents. */
function dollarsToCents(dollars: number): bigint {
  return BigInt(Math.round(dollars * 100));
}

/** Convert a percent with at most 2 decimals to integer hundredths of a percent. */
function percentToHundredths(percent: number): bigint {
  return BigInt(Math.round(percent * 100));
}

function assertUnitPrice(value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`unitPrice must be a finite, non-negative number, got ${value}`);
  }
}

function assertQuantity(value: number): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`quantity must be a positive integer, got ${value}`);
  }
}

function assertTaxRate(value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`taxRatePercent must be a finite, non-negative number, got ${value}`);
  }
}

function assertDiscount(value: number): void {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new RangeError(`discountPercent must be a finite number between 0 and 100, got ${value}`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  assertDiscount(discountPercent);
  const discountHundredths = percentToHundredths(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    assertUnitPrice(item.unitPrice);
    assertQuantity(item.quantity);
    const taxRatePercent = item.taxRatePercent ?? 0;
    assertTaxRate(taxRatePercent);

    // Line subtotal in cents (exact integer).
    const lineSubtotal = dollarsToCents(item.unitPrice) * BigInt(item.quantity);

    // Line discount: subtotal * discountPercent / 100, rounded half up.
    // discountHundredths is percent * 100, so divide by 10000 in total.
    const lineDiscount = divRoundHalfUp10000(lineSubtotal * discountHundredths);

    // Line tax on the discounted amount: (subtotal - discount) * taxRate / 100, rounded half up.
    const taxHundredths = percentToHundredths(taxRatePercent);
    const lineTax = divRoundHalfUp10000((lineSubtotal - lineDiscount) * taxHundredths);

    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
}
