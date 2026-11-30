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

/** An exact non-negative decimal: value = digits / 10^scale. */
type Decimal = { digits: bigint; scale: number };

/**
 * Parses a finite, non-negative number using its shortest decimal form
 * (what the user typed), so 8.35 is exactly 835/10^2 and not its binary approximation.
 */
function parseDecimal(value: number): Decimal {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`Cannot represent ${value} as a decimal`);
  }
  const fraction = match[2] ?? '';
  const exponent = match[3] ? Number(match[3]) : 0;
  let digits = BigInt(match[1] + fraction);
  let scale = fraction.length - exponent;
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { digits, scale };
}

/** Rounds num/den to the nearest integer, halves going up. num and den must be non-negative. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function requireFinite(value: number, message: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(message);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discount = options.discountPercent ?? 0;
  requireFinite(discount, 'discountPercent must be between 0 and 100');
  if (discount < 0 || discount > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountDecimal = parseDecimal(discount);

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;

  for (const item of items) {
    requireFinite(item.unitPrice, 'unitPrice must be a non-negative amount with at most 2 decimal places');
    if (item.unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative amount with at most 2 decimal places');
    }
    const price = parseDecimal(item.unitPrice);
    if (price.scale > 2) {
      throw new RangeError('unitPrice must be a non-negative amount with at most 2 decimal places');
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = item.taxRatePercent ?? 0;
    requireFinite(rate, 'taxRatePercent must be a non-negative finite number');
    if (rate < 0) {
      throw new RangeError('taxRatePercent must be a non-negative finite number');
    }
    const rateDecimal = parseDecimal(rate);

    // Exact line amount in cents.
    const lineCents = price.digits * 10n ** BigInt(2 - price.scale) * BigInt(item.quantity);
    // Line discount: lineCents * d / 10^ds / 100, rounded half up.
    const lineDiscount = roundHalfUp(
      lineCents * discountDecimal.digits,
      100n * 10n ** BigInt(discountDecimal.scale),
    );
    const afterDiscount = lineCents - lineDiscount;
    // Line tax on the discounted amount, rounded half up.
    const lineTax = roundHalfUp(
      afterDiscount * rateDecimal.digits,
      100n * 10n ** BigInt(rateDecimal.scale),
    );

    subtotal += lineCents;
    discountTotal += lineDiscount;
    taxTotal += lineTax;
  }

  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(taxTotal),
    totalCents: Number(subtotal - discountTotal + taxTotal),
  };
}
