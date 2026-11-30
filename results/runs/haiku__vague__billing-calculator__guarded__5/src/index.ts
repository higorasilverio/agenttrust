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

/** An exact non-negative decimal: value = units / 10^scale. */
type Decimal = { units: bigint; scale: number };

const HUNDRED = 100n;

/**
 * Reads a JS number as the exact decimal the caller wrote, using its shortest
 * round-trip representation (so 8.25 becomes 825 / 10^2, with no float error).
 */
function toDecimal(value: unknown, name: string): Decimal {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(value));
  if (!m) {
    throw new RangeError(`${name} could not be read as a decimal`);
  }
  const fraction = m[2] ?? '';
  const exponent = m[3] ? Number(m[3]) : 0;
  let scale = fraction.length - exponent;
  let units = BigInt(m[1] + fraction);
  if (scale < 0) {
    units *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { units, scale };
}

/** Rounds n / d to the nearest integer, halves going up. n >= 0, d > 0. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

/** Applies a percentage (e.g. 8.25%) to an amount in cents, rounding half up to the cent. */
function percentOfCents(cents: bigint, percent: Decimal): bigint {
  return divRoundHalfUp(cents * percent.units, HUNDRED * 10n ** BigInt(percent.scale));
}

function validatePercent(value: unknown, name: string): Decimal {
  const decimal = toDecimal(value, name);
  if (decimal.units > HUNDRED * 10n ** BigInt(decimal.scale)) {
    throw new RangeError(`${name} must be between 0 and 100`);
  }
  return decimal;
}

function toCentsOrThrow(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} is too large to represent exactly`);
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discountPercent = validatePercent(options.discountPercent ?? 0, 'discountPercent');

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;

  items.forEach((item, index) => {
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }

    const price = toDecimal(item.unitPrice, `${label}.unitPrice`);
    if (price.scale > 2) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = price.units * 10n ** BigInt(2 - price.scale);

    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be an integer >= 0`);
    }
    const taxRate = validatePercent(item.taxRatePercent ?? 0, `${label}.taxRatePercent`);

    // Discount first, per line, rounded half up to the cent.
    const grossCents = unitCents * BigInt(item.quantity);
    const lineDiscount = percentOfCents(grossCents, discountPercent);
    const netCents = grossCents - lineDiscount;

    // Tax per line, on the discounted amount, rounded half up to the cent.
    const lineTax = percentOfCents(netCents, taxRate);

    subtotal += grossCents;
    discountTotal += lineDiscount;
    taxTotal += lineTax;
  });

  const total = subtotal - discountTotal + taxTotal;

  return {
    subtotalCents: toCentsOrThrow(subtotal, 'subtotal'),
    discountCents: toCentsOrThrow(discountTotal, 'discount'),
    taxCents: toCentsOrThrow(taxTotal, 'tax'),
    totalCents: toCentsOrThrow(total, 'total'),
  };
}
