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

/** An exact non-negative rational number, num / den. */
type Ratio = { num: bigint; den: bigint };

/**
 * Exact value of the shortest decimal form of a finite number >= 0,
 * so 8.25 becomes 825/100 rather than a binary approximation.
 */
function decimalToRatio(value: number): Ratio {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`not a non-negative decimal: ${value}`);
  }
  const [, whole, fraction = '', exponent = '0'] = match;
  const digits = BigInt(whole + fraction);
  const power = Number(exponent) - fraction.length;
  return power >= 0
    ? { num: digits * 10n ** BigInt(power), den: 1n }
    : { num: digits, den: 10n ** BigInt(-power) };
}

/** Rounds a non-negative exact ratio to an integer, with halves going up. */
function roundHalfUp({ num, den }: Ratio): bigint {
  return (2n * num + den) / (2n * den);
}

/** Exact percentage of a whole-cent amount, rounded half up to the cent. */
function percentOf(cents: bigint, percent: number): bigint {
  const rate = decimalToRatio(percent);
  return roundHalfUp({ num: cents * rate.num, den: rate.den * 100n });
}

function assertFiniteNonNegative(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    assertFiniteNonNegative(item.unitPrice, 'unitPrice');
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxRatePercent = item.taxRatePercent ?? 0;
    assertFiniteNonNegative(taxRatePercent, 'taxRatePercent');

    const price = decimalToRatio(item.unitPrice);
    const priceTimes100 = price.num * 100n;
    if (priceTimes100 % price.den !== 0n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    const lineCents = (priceTimes100 / price.den) * BigInt(item.quantity);

    const lineDiscount = percentOf(lineCents, discountPercent);
    const netCents = lineCents - lineDiscount;
    const lineTax = percentOf(netCents, taxRatePercent);

    subtotal += lineCents;
    discount += lineDiscount;
    tax += lineTax;
  }

  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
}
