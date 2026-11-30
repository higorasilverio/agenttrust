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

/** Percentages are stored as integers scaled by 10^6 (so 8.25% -> 8_250_000). */
const PERCENT_SCALE = 1_000_000n;
/** A percent scaled by PERCENT_SCALE, applied to cents, yields cents * 100 * PERCENT_SCALE. */
const RATIO_DIVISOR = 100n * PERCENT_SCALE;
const EPSILON = 1e-9;

function fail(message: string): never {
  throw new RangeError(message);
}

function isNearInteger(x: number): boolean {
  return Math.abs(x - Math.round(x)) < EPSILON * Math.max(1, Math.abs(x));
}

/** Converts dollars (at most 2 decimal places) to integer cents. */
function dollarsToCents(unitPrice: number): bigint {
  if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
    fail(`unitPrice must be a finite non-negative number, got ${unitPrice}`);
  }
  const scaled = unitPrice * 100;
  if (!isNearInteger(scaled)) {
    fail(`unitPrice must have at most 2 decimal places, got ${unitPrice}`);
  }
  return BigInt(Math.round(scaled));
}

/** Converts a percentage to an integer scaled by PERCENT_SCALE. */
function percentToScaled(name: string, value: number, min: number, max: number): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    fail(`${name} must be a finite number from ${min} to ${max}, got ${value}`);
  }
  const scaled = value * 1_000_000;
  if (!isNearInteger(scaled)) {
    fail(`${name} must have at most 6 decimal places, got ${value}`);
  }
  return BigInt(Math.round(scaled));
}

/**
 * Computes round-half-up(amountCents * percentScaled / 100 / PERCENT_SCALE)
 * using exact integer arithmetic. Both inputs must be non-negative.
 */
function percentOf(amountCents: bigint, percentScaled: bigint): bigint {
  const numerator = amountCents * percentScaled;
  return (2n * numerator + RATIO_DIVISOR) / (2n * RATIO_DIVISOR);
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    fail(`${name} is too large to represent exactly in cents`);
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    fail('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    fail('options must be an object');
  }

  const discountScaled = percentToScaled(
    'discountPercent',
    options.discountPercent ?? 0,
    0,
    100,
  );

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  items.forEach((item, index) => {
    if (item === null || typeof item !== 'object') {
      fail(`items[${index}] must be an object`);
    }
    const unitCents = dollarsToCents(item.unitPrice);
    const quantity = item.quantity;
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
      fail(`items[${index}].quantity must be a non-negative integer, got ${quantity}`);
    }
    const taxScaled = percentToScaled(
      `items[${index}].taxRatePercent`,
      item.taxRatePercent ?? 0,
      0,
      100,
    );

    const lineCents = unitCents * BigInt(quantity);
    const lineDiscount = percentOf(lineCents, discountScaled);
    const netCents = lineCents - lineDiscount;
    const lineTax = percentOf(netCents, taxScaled);

    subtotal += lineCents;
    discount += lineDiscount;
    tax += lineTax;
  });

  const total = subtotal - discount + tax;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotal'),
    discountCents: toSafeNumber(discount, 'discount'),
    taxCents: toSafeNumber(tax, 'tax'),
    totalCents: toSafeNumber(total, 'total'),
  };
}
