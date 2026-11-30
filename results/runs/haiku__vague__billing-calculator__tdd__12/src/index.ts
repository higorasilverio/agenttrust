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

function unitPriceToCents(price: number): number {
  if (!Number.isFinite(price) || price < 0) {
    throw new RangeError(`unitPrice must be a finite non-negative number, got ${price}`);
  }
  const cents = Math.round(price * 100);
  if (Math.abs(cents - price * 100) > 1e-6) {
    throw new RangeError(`unitPrice must have at most 2 decimal places, got ${price}`);
  }
  return cents;
}

/** Splits a finite number into exact decimal parts: value = digits * 10^exp. */
function decimalParts(value: number): { digits: bigint; exp: number } {
  const [mantissa, exponent] = String(value).split('e');
  const [integerPart, fraction = ''] = mantissa.split('.');
  return {
    digits: BigInt(integerPart + fraction),
    exp: (exponent ? Number(exponent) : 0) - fraction.length,
  };
}

/** Exact `cents * percent / 100`, rounded half up to a whole cent. Both inputs must be non-negative. */
function percentOfCents(cents: number, percent: number): number {
  const { digits, exp } = decimalParts(percent);
  let numerator = BigInt(cents) * digits;
  let denominator = 100n;
  if (exp >= 0) {
    numerator *= 10n ** BigInt(exp);
  } else {
    denominator *= 10n ** BigInt(-exp);
  }
  return Number((2n * numerator + denominator) / (2n * denominator));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be between 0 and 100, got ${discountPercent}`);
  }

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const unitCents = unitPriceToCents(item.unitPrice);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`quantity must be a non-negative integer, got ${item.quantity}`);
    }
    const taxRatePercent = item.taxRatePercent ?? 0;
    if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
      throw new RangeError(`taxRatePercent must be a finite non-negative number, got ${taxRatePercent}`);
    }
    const lineCents = unitCents * item.quantity;
    const lineDiscountCents = percentOfCents(lineCents, discountPercent);
    const netCents = lineCents - lineDiscountCents;
    subtotalCents += lineCents;
    discountCents += lineDiscountCents;
    taxCents += percentOfCents(netCents, taxRatePercent);
  }

  return {
    subtotalCents,
    discountCents,
    taxCents,
    totalCents: subtotalCents - discountCents + taxCents,
  };
}
