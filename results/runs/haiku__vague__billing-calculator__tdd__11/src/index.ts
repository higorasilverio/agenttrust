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

/** Max decimal places accepted for percentages. */
const MAX_PERCENT_DECIMALS = 10;

/**
 * Converts a finite, non-negative decimal number into an exact fraction
 * `n / scale` using at most `maxDecimals` decimal places.
 */
function toExactDecimal(value: number, maxDecimals: number): { n: bigint; scale: bigint } {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`Expected a finite non-negative number, got ${value}`);
  }
  for (let d = 0; d <= maxDecimals; d++) {
    const scaled = value * 10 ** d;
    const rounded = Math.round(scaled);
    if (Math.abs(scaled - rounded) < 1e-6) {
      return { n: BigInt(rounded), scale: 10n ** BigInt(d) };
    }
  }
  throw new RangeError(`Expected at most ${maxDecimals} decimal places, got ${value}`);
}

/** Divides num/den (both non-negative, den > 0) and rounds half up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function percentFraction(percent: number): { n: bigint; den: bigint } {
  const { n, scale } = toExactDecimal(percent, MAX_PERCENT_DECIMALS);
  if (n > 100n * scale) {
    throw new RangeError(`Percent must be between 0 and 100, got ${percent}`);
  }
  return { n, den: scale * 100n };
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discount = percentFraction(options.discountPercent ?? 0);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const price = toExactDecimal(item.unitPrice, 2);
    const unitCents = (price.n * 100n) / price.scale;

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`Quantity must be a non-negative integer, got ${item.quantity}`);
    }
    const tax = percentFraction(item.taxRatePercent ?? 0);

    const gross = unitCents * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(gross * discount.n, discount.den);
    const net = gross - lineDiscount;
    const lineTax = divRoundHalfUp(net * tax.n, tax.den);

    subtotalCents += gross;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
