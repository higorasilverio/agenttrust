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

/** An exact rational number num / den, with den > 0. */
type Fraction = { num: bigint; den: bigint };

/**
 * Converts a finite, non-negative decimal number to an exact fraction using its
 * shortest decimal representation (so 8.25 becomes 825/100, not a binary approximation).
 */
function toFraction(value: number): Fraction {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`Not a plain decimal number: ${value}`);
  }
  const [, intPart, fracPart = '', exponent = '0'] = match;
  const digits = BigInt(intPart + fracPart);
  const scale = fracPart.length - Number(exponent);
  if (scale >= 0) {
    return { num: digits, den: 10n ** BigInt(scale) };
  }
  return { num: digits * 10n ** BigInt(-scale), den: 1n };
}

/** Rounds num / den to the nearest integer, with halves rounded up. Requires num >= 0. */
function roundHalfUp({ num, den }: Fraction): bigint {
  return (2n * num + den) / (2n * den);
}

function assertFinite(value: unknown, name: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
}

function assertPercent(value: number, name: string): void {
  assertFinite(value, name);
  if (value < 0 || value > 100) {
    throw new RangeError(`${name} must be between 0 and 100`);
  }
}

function unitPriceToCents(unitPrice: number): bigint {
  assertFinite(unitPrice, 'unitPrice');
  if (unitPrice < 0) {
    throw new RangeError('unitPrice must not be negative');
  }
  const { num, den } = toFraction(unitPrice);
  const scaled = num * 100n;
  if (scaled % den !== 0n) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return scaled / den;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  assertPercent(discountPercent, 'discountPercent');
  const discountFraction = toFraction(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const unitCents = unitPriceToCents(item.unitPrice);

    const { quantity } = item;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }

    const taxRatePercent = item.taxRatePercent ?? 0;
    assertFinite(taxRatePercent, 'taxRatePercent');
    if (taxRatePercent < 0) {
      throw new RangeError('taxRatePercent must not be negative');
    }
    const taxFraction = toFraction(taxRatePercent);

    const lineCents = unitCents * BigInt(quantity);
    // Percent -> fraction: divide by 100.
    const lineDiscount = roundHalfUp({
      num: lineCents * discountFraction.num,
      den: discountFraction.den * 100n,
    });
    const netCents = lineCents - lineDiscount;
    const lineTax = roundHalfUp({
      num: netCents * taxFraction.num,
      den: taxFraction.den * 100n,
    });

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
