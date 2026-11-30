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

/**
 * Converts a finite, non-negative decimal number into an exact fraction
 * `num / den` using BigInt, so no binary floating-point error leaks into money.
 * Floats are read through their 10-decimal representation, which recovers the
 * intended decimal value for normal inputs such as 8.25 or 19.99.
 */
function parseDecimal(n: number): { num: bigint; den: bigint } {
  const [intPart, fracRaw = ''] = n.toFixed(10).split('.');
  const frac = fracRaw.replace(/0+$/, '');
  return { num: BigInt(intPart + frac), den: 10n ** BigInt(frac.length) };
}

/** Round-half-up of num / den for non-negative num and positive den. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function assertFiniteInRange(value: number, min: number, max: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a finite number between ${min} and ${max}`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  assertFiniteInRange(discountPercent, 0, 100, 'discountPercent');
  const discount = parseDecimal(discountPercent);

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;

  for (const item of items) {
    const unitPrice = item.unitPrice;
    const quantity = item.quantity;
    const taxRatePercent = item.taxRatePercent ?? 0;

    assertFiniteInRange(unitPrice, 0, Number.MAX_SAFE_INTEGER / 100, 'unitPrice');
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    assertFiniteInRange(taxRatePercent, 0, 100, 'taxRatePercent');

    // Price in cents: at most 2 decimal places, otherwise it is not a valid dollar amount.
    const price = parseDecimal(unitPrice);
    if (price.den > 100n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    const unitCents = price.num * (100n / price.den);

    const tax = parseDecimal(taxRatePercent);

    // Each line: exact line amount, discount rounded half up, then tax on the
    // discounted amount rounded half up. Lines are summed afterwards.
    const lineSubtotal = unitCents * BigInt(quantity);
    const lineDiscount = divRoundHalfUp(lineSubtotal * discount.num, 100n * discount.den);
    const lineNet = lineSubtotal - lineDiscount;
    const lineTax = divRoundHalfUp(lineNet * tax.num, 100n * tax.den);

    subtotal += lineSubtotal;
    discountTotal += lineDiscount;
    taxTotal += lineTax;
  }

  const total = subtotal - discountTotal + taxTotal;
  const result: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(taxTotal),
    totalCents: Number(total),
  };
  for (const value of Object.values(result)) {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError('invoice amount is outside the safe integer range');
    }
  }
  return result;
}
