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

/** Percentages are held as integers scaled by 10^6 (six decimal places). */
const PCT_DIGITS = 6;
const PCT_SCALE = 10n ** BigInt(PCT_DIGITS);
const HUNDRED_PCT = 100n * PCT_SCALE;

/**
 * Converts a decimal number to an integer scaled by 10^digits.
 * Throws RangeError if the value is not finite or has more decimal places than allowed.
 */
function toScaled(value: number, digits: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const scaled = value * 10 ** digits;
  const rounded = Math.round(scaled);
  // Tolerate floating-point noise only; a real extra decimal place is rejected.
  if (Math.abs(scaled - rounded) > 1e-9 * Math.max(1, Math.abs(scaled))) {
    throw new RangeError(`${name} has more than ${digits} decimal places`);
  }
  return BigInt(rounded);
}

/** Percentage input, validated to be within [0, 100], as a scaled integer. */
function percentScaled(value: number | undefined, name: string): bigint {
  const pct = toScaled(value ?? 0, PCT_DIGITS, name);
  if (pct < 0n || pct > HUNDRED_PCT) {
    throw new RangeError(`${name} must be between 0 and 100`);
  }
  return pct;
}

/** Rounds num/den (both non-negative) to the nearest integer, halves going up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPct = percentScaled(options.discountPercent, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;

    const unitCents = toScaled(item.unitPrice, 2, `${label}.unitPrice`);
    if (unitCents < 0n) {
      throw new RangeError(`${label}.unitPrice must not be negative`);
    }

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const quantity = BigInt(item.quantity);

    const taxPct = percentScaled(item.taxRatePercent, `${label}.taxRatePercent`);

    // Each line: discount is rounded half up to the cent, then tax is computed on the
    // discounted amount and also rounded half up to the cent.
    const gross = unitCents * quantity;
    const lineDiscount = divRoundHalfUp(gross * discountPct, HUNDRED_PCT);
    const net = gross - lineDiscount;
    const lineTax = divRoundHalfUp(net * taxPct, HUNDRED_PCT);

    subtotalCents += gross;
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
