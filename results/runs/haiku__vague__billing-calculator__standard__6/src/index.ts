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

/** Percentages are stored as integers scaled by 10^6 (up to 6 decimal places). */
const PCT_SCALE = 1_000_000n;
/** Denominator for `cents * pctScaled / 100 / 100 / 1e6`: cents * percent / 100 with percent scaled. */
const PCT_DENOM = 100n * PCT_SCALE;
const EPS = 1e-6;

function invalid(message: string): never {
  throw new RangeError(message);
}

/** Converts a dollar amount with at most 2 decimal places to integer cents. */
function dollarsToCents(value: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    invalid(`${name} must be a finite number >= 0`);
  }
  const scaled = value * 100;
  const cents = Math.round(scaled);
  if (Math.abs(scaled - cents) > EPS) {
    invalid(`${name} must have at most 2 decimal places`);
  }
  return BigInt(cents);
}

/** Converts a percentage (0 to 100, up to 6 decimal places) to an integer scaled by PCT_SCALE. */
function percentToScaled(value: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
    invalid(`${name} must be between 0 and 100`);
  }
  const scaled = value * 1_000_000;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > EPS) {
    invalid(`${name} must have at most 6 decimal places`);
  }
  return BigInt(rounded);
}

/** Divides n by d (both non-negative) rounding half up to the nearest integer. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    invalid('items must be an array');
  }

  const discountScaled =
    options.discountPercent === undefined ? 0n : percentToScaled(options.discountPercent, 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (typeof item !== 'object' || item === null) {
      invalid(`${label} must be an object`);
    }
    const unitCents = dollarsToCents(item.unitPrice, `${label}.unitPrice`);
    if (typeof item.quantity !== 'number' || !Number.isInteger(item.quantity) || item.quantity < 0) {
      invalid(`${label}.quantity must be an integer >= 0`);
    }
    const taxScaled =
      item.taxRatePercent === undefined ? 0n : percentToScaled(item.taxRatePercent, `${label}.taxRatePercent`);

    const lineGross = unitCents * BigInt(item.quantity);
    // Discount is rounded half up per line, in whole cents.
    const lineDiscount = divRoundHalfUp(lineGross * discountScaled, PCT_DENOM);
    const lineNet = lineGross - lineDiscount;
    // Tax is rounded half up per line, in whole cents, on the discounted amount.
    const lineTax = divRoundHalfUp(lineNet * taxScaled, PCT_DENOM);

    subtotal += lineGross;
    discount += lineDiscount;
    tax += lineTax;
  }

  const total = subtotal - discount + tax;
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
