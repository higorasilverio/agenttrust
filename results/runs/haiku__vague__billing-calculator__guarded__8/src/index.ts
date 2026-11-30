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

/** Percentages are carried as integers scaled by 10^6 (six decimal places). */
const PERCENT_SCALE_NUM = 1_000_000;
const PERCENT_SCALE = BigInt(PERCENT_SCALE_NUM);
/** Divisor for "x percent of y" when both are scaled: 100 * PERCENT_SCALE. */
const PERCENT_DIVISOR = 100n * PERCENT_SCALE;

/**
 * Converts a decimal number to an integer scaled by `scale`, rejecting
 * values that are not finite or that have more decimal places than `scale` allows.
 */
function toScaledInt(value: unknown, scale: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const raw = value * scale;
  const scaled = Math.round(raw);
  const tolerance = Math.max(1e-6, Math.abs(raw) * 1e-12);
  if (Math.abs(raw - scaled) > tolerance) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Integer division of non-negative values, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent)) {
    throw new RangeError('discountPercent must be a finite number');
  }
  if (discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = toScaledInt(discountPercent, PERCENT_SCALE_NUM, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const unitCents = toScaledInt(item.unitPrice, 100, 'unitPrice');
    if (unitCents < 0n) {
      throw new RangeError('unitPrice must not be negative');
    }

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const lineCents = unitCents * BigInt(item.quantity);

    const lineDiscount = divRoundHalfUp(lineCents * discountScaled, PERCENT_DIVISOR);
    const netCents = lineCents - lineDiscount;

    const taxRatePercent = item.taxRatePercent ?? 0;
    if (typeof taxRatePercent !== 'number' || !Number.isFinite(taxRatePercent)) {
      throw new RangeError('taxRatePercent must be a finite number');
    }
    if (taxRatePercent < 0) {
      throw new RangeError('taxRatePercent must not be negative');
    }
    const taxScaled = toScaledInt(taxRatePercent, PERCENT_SCALE_NUM, 'taxRatePercent');
    const lineTax = divRoundHalfUp(netCents * taxScaled, PERCENT_DIVISOR);

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  const max = BigInt(Number.MAX_SAFE_INTEGER);
  if (totalCents > max || subtotalCents > max) {
    throw new RangeError('invoice amount exceeds the safe integer range');
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
}
