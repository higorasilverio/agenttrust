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

/** Percentages are stored as integers scaled by 10^4 (up to 4 decimal places). */
const PERCENT_SCALE = 10_000n;
/** Percent values are scaled to 10^4, so a cent-amount divided by 100 * 10^4. */
const PERCENT_DIVISOR = 100n * PERCENT_SCALE;
const PERCENT_MAX_DECIMALS = 4;
const TOLERANCE = 1e-6;

/**
 * Converts a number to an integer scaled by 10^places, rejecting values that
 * have more decimal places than `places` (beyond floating-point noise).
 */
function scaleExact(value: unknown, places: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const factor = 10 ** places;
  const raw = value * factor;
  const scaled = Math.round(raw);
  if (Math.abs(raw - scaled) > TOLERANCE) {
    throw new RangeError(`${name} must have at most ${places} decimal places`);
  }
  return BigInt(scaled);
}

/** Integer division of a non-negative numerator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function validatePercent(value: unknown, name: string, min: number, max: number): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a number from ${min} to ${max}`);
  }
  return scaleExact(value, PERCENT_MAX_DECIMALS, name);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discountScaled =
    options.discountPercent === undefined
      ? 0n
      : validatePercent(options.discountPercent, 'discountPercent', 0, 100);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }

    const unitPriceCents = scaleExact(item.unitPrice, 2, `${label}.unitPrice`);
    if (unitPriceCents < 0n) {
      throw new RangeError(`${label}.unitPrice must not be negative`);
    }

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const quantity = BigInt(item.quantity);

    const taxScaled =
      item.taxRatePercent === undefined
        ? 0n
        : validatePercent(item.taxRatePercent, `${label}.taxRatePercent`, 0, 100);

    // Everything below is exact integer arithmetic on cents and scaled percents.
    const lineGrossCents = unitPriceCents * quantity;
    const lineDiscountCents = divRoundHalfUp(lineGrossCents * discountScaled, PERCENT_DIVISOR);
    const lineNetCents = lineGrossCents - lineDiscountCents;
    const lineTaxCents = divRoundHalfUp(lineNetCents * taxScaled, PERCENT_DIVISOR);

    subtotalCents += lineGrossCents;
    discountCents += lineDiscountCents;
    taxCents += lineTaxCents;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  const invoice: Invoice = {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
  for (const [key, value] of Object.entries(invoice)) {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`${key} is outside the safe integer range`);
    }
  }
  return invoice;
}
