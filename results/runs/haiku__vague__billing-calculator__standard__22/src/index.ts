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

/** An exact decimal value: digits / 10^scale, with digits >= 0 and scale >= 0. */
type Decimal = { digits: bigint; scale: bigint };

/**
 * Converts a finite, non-negative JS number to its exact decimal form using the
 * shortest round-trip representation (so 8.25 -> 825 / 10^2, not the binary approximation).
 */
function toDecimal(value: number, name: string): Decimal {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(value.toString());
  if (!match) {
    throw new RangeError(`${name} could not be parsed`);
  }
  const intPart = match[1];
  const fracPart = match[2] ?? '';
  const exponent = match[3] ? Number(match[3]) : 0;
  let scale = fracPart.length - exponent;
  let digits = BigInt(intPart + fracPart);
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { digits, scale: BigInt(scale) };
}

/** Converts a dollar amount to whole cents. Throws if it has more than 2 decimal places. */
function dollarsToCents(value: number, name: string): bigint {
  const { digits, scale } = toDecimal(value, name);
  const cents = digits * 100n;
  const denom = 10n ** scale;
  if (cents % denom !== 0n) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return cents / denom;
}

/**
 * Computes round-half-up(numerator / denominator) for non-negative values,
 * exactly, using integer arithmetic.
 */
function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

/**
 * Returns amount * (percent / 100), rounded half up to whole cents.
 * `percent` is an exact decimal; amount is in cents.
 */
function percentOfCents(amountCents: bigint, percent: Decimal): bigint {
  const denominator = 100n * 10n ** percent.scale;
  return roundHalfUp(amountCents * percent.digits, denominator);
}

function assertSafe(value: bigint, name: string): number {
  const asNumber = Number(value);
  if (!Number.isSafeInteger(asNumber)) {
    throw new RangeError(`${name} is too large to represent exactly`);
  }
  return asNumber;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountRate = toDecimal(discountPercent, 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  items.forEach((item, index) => {
    const label = `items[${index}]`;
    const unitCents = dollarsToCents(item.unitPrice, `${label}.unitPrice`);

    const quantity = item.quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    const taxRatePercent = item.taxRatePercent ?? 0;
    const taxRate = toDecimal(taxRatePercent, `${label}.taxRatePercent`);

    // Gross line amount in cents (exact: unit price is whole cents, quantity is an integer).
    const grossCents = unitCents * BigInt(quantity);
    // Discount is applied to the line before tax; each line rounds half up.
    const lineDiscount = percentOfCents(grossCents, discountRate);
    const netCents = grossCents - lineDiscount;
    const lineTax = percentOfCents(netCents, taxRate);

    subtotal += grossCents;
    discount += lineDiscount;
    tax += lineTax;
  });

  const total = subtotal - discount + tax;

  return {
    subtotalCents: assertSafe(subtotal, 'subtotal'),
    discountCents: assertSafe(discount, 'discount'),
    taxCents: assertSafe(tax, 'tax'),
    totalCents: assertSafe(total, 'total'),
  };
}
