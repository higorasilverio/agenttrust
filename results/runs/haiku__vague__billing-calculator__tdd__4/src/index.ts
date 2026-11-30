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

/** An exact decimal value: digits / 10^scale. */
type Decimal = { digits: bigint; scale: number };

/**
 * Converts a JS number to an exact decimal using its shortest round-trip
 * representation, so 1.005 becomes 1005 / 10^3 rather than a binary approximation.
 */
function toDecimal(value: number): Decimal {
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`Not a decimal number: ${value}`);
  }
  const [, sign, intPart, fracPart = '', exp = '0'] = match;
  let digits = BigInt(intPart + fracPart) * (sign === '-' ? -1n : 1n);
  let scale = fracPart.length - Number(exp);
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { digits, scale };
}

/** Rounds num / den to the nearest integer, with halves rounded up (away from zero for positives). */
function roundHalfUp(num: bigint, den: bigint): bigint {
  const negative = num < 0n !== den < 0n;
  const absNum = num < 0n ? -num : num;
  const absDen = den < 0n ? -den : den;
  const rounded = (2n * absNum + absDen) / (2n * absDen);
  return negative ? -rounded : rounded;
}

/** Returns `percent` percent of `cents`, rounded half up to the cent. */
function percentOf(cents: bigint, percent: Decimal): bigint {
  return roundHalfUp(cents * percent.digits, 10n ** BigInt(percent.scale) * 100n);
}

function invalid(message: string): never {
  throw new RangeError(message);
}

/** Validates a line item and returns its unit price in exact decimal form. */
function checkLine(item: LineItem): Decimal {
  if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
    invalid(`unitPrice must be a non-negative number, got ${item.unitPrice}`);
  }
  const unit = toDecimal(item.unitPrice);
  if (unit.scale > 2) {
    invalid(`unitPrice must have at most 2 decimal places, got ${item.unitPrice}`);
  }
  if (!Number.isInteger(item.quantity) || item.quantity < 0) {
    invalid(`quantity must be a non-negative integer, got ${item.quantity}`);
  }
  const taxRate = item.taxRatePercent ?? 0;
  if (!Number.isFinite(taxRate) || taxRate < 0) {
    invalid(`taxRatePercent must be a non-negative number, got ${taxRate}`);
  }
  return unit;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountValue = options.discountPercent ?? 0;
  if (!Number.isFinite(discountValue) || discountValue < 0 || discountValue > 100) {
    invalid(`discountPercent must be between 0 and 100, got ${discountValue}`);
  }
  const discountPercent = toDecimal(discountValue);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;
  for (const item of items) {
    const unit = checkLine(item);
    const unitCents = roundHalfUp(unit.digits * 100n, 10n ** BigInt(unit.scale));
    const lineCents = unitCents * BigInt(item.quantity);
    const lineDiscount = percentOf(lineCents, discountPercent);
    const netCents = lineCents - lineDiscount;

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += percentOf(netCents, toDecimal(item.taxRatePercent ?? 0));
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
