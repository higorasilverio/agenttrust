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

/** Exact rational number num/den with den > 0. */
type Rational = { num: bigint; den: bigint };

/**
 * Exact decimal value of a non-negative finite number, taken from its
 * shortest round-trip representation (so 8.25 is exactly 825/100).
 */
function toRational(n: number): Rational {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(n));
  if (!match) {
    throw new RangeError(`Unsupported number: ${n}`);
  }
  const intPart = match[1]!;
  const fracPart = match[2] ?? '';
  const exp = match[3] ? Number(match[3]) : 0;
  const digits = BigInt(intPart + fracPart);
  const scale = fracPart.length - exp;
  if (scale >= 0) {
    return { num: digits, den: 10n ** BigInt(scale) };
  }
  return { num: digits * 10n ** BigInt(-scale), den: 1n };
}

/** Round a non-negative rational n/d to the nearest integer, ties up. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function checkFiniteNonNegative(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0, got ${value}`);
  }
}

function toSafeNumber(value: bigint, name: string): number {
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

  const discountPercent = options.discountPercent ?? 0;
  checkFiniteNonNegative(discountPercent, 'discountPercent');
  if (discountPercent > 100) {
    throw new RangeError(`discountPercent must be between 0 and 100, got ${discountPercent}`);
  }
  const discount = toRational(discountPercent);

  let subtotal = 0n;
  let totalDiscount = 0n;
  let totalTax = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    checkFiniteNonNegative(item.unitPrice, `${label}.unitPrice`);
    checkFiniteNonNegative(item.quantity, `${label}.quantity`);
    if (!Number.isInteger(item.quantity)) {
      throw new RangeError(`${label}.quantity must be a whole number, got ${item.quantity}`);
    }
    const taxRatePercent = item.taxRatePercent ?? 0;
    checkFiniteNonNegative(taxRatePercent, `${label}.taxRatePercent`);

    // Price in cents must be a whole number of cents.
    const priceCentsExact = toRational(item.unitPrice);
    const priceCentsScaled = priceCentsExact.num * 100n;
    if (priceCentsScaled % priceCentsExact.den !== 0n) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places, got ${item.unitPrice}`);
    }
    const unitCents = priceCentsScaled / priceCentsExact.den;

    // Gross line amount in cents (exact integer).
    const gross = unitCents * BigInt(item.quantity);

    // Discount on this line, rounded half up to the cent.
    // discount % = discount.num / discount.den percent = discount.num / (100 * discount.den)
    const lineDiscount = roundHalfUp(gross * discount.num, 100n * discount.den);
    const net = gross - lineDiscount;

    // Tax on the discounted line, rounded half up to the cent.
    const tax = toRational(taxRatePercent);
    const lineTax = roundHalfUp(net * tax.num, 100n * tax.den);

    subtotal += gross;
    totalDiscount += lineDiscount;
    totalTax += lineTax;
  }

  const subtotalCents = toSafeNumber(subtotal, 'subtotalCents');
  const discountCents = toSafeNumber(totalDiscount, 'discountCents');
  const taxCents = toSafeNumber(totalTax, 'taxCents');
  const totalCents = toSafeNumber(subtotal - totalDiscount + totalTax, 'totalCents');

  return { subtotalCents, discountCents, taxCents, totalCents };
}
