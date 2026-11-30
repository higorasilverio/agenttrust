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

/** Exact decimal value: digits / 10^scale. */
type Decimal = { digits: bigint; scale: number };

/** Exact decimal value of a JS number, taken from its shortest decimal string. */
function decimalParts(x: number): Decimal {
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/i.exec(String(x));
  if (!match) throw new RangeError(`not a finite number: ${x}`);
  const [, sign, intPart, fracPart = '', exp = '0'] = match;
  const shift = Number(exp) - fracPart.length;
  let digits = BigInt(intPart + fracPart);
  let scale = 0;
  if (shift >= 0) digits *= 10n ** BigInt(shift);
  else scale = -shift;
  return { digits: sign ? -digits : digits, scale };
}

/** n / d rounded half up (away from zero for non-negative values). d must be > 0. */
function roundHalfUpDiv(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

/** Throws RangeError unless value is a finite number within [min, max]. */
function assertInRange(value: number, name: string, min: number, max: number): void {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a finite number from ${min} to ${max}, got ${value}`);
  }
}

/** amount * percent / 100, rounded half up to the cent. */
function percentOf(amountCents: bigint, percent: Decimal): bigint {
  return roundHalfUpDiv(amountCents * percent.digits, 100n * 10n ** BigInt(percent.scale));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  assertInRange(discountPercent, 'discountPercent', 0, 100);
  const discount = decimalParts(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;
  for (const item of items) {
    assertInRange(item.unitPrice, 'unitPrice', 0, Infinity);
    const price = decimalParts(item.unitPrice);
    if (price.scale > 2) throw new RangeError(`unitPrice has more than 2 decimal places: ${item.unitPrice}`);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`quantity must be a non-negative integer, got ${item.quantity}`);
    }
    const unitCents = roundHalfUpDiv(price.digits * 100n, 10n ** BigInt(price.scale));
    const lineCents = unitCents * BigInt(item.quantity);
    subtotalCents += lineCents;

    const lineDiscount = percentOf(lineCents, discount);
    discountCents += lineDiscount;

    const taxRatePercent = item.taxRatePercent ?? 0;
    assertInRange(taxRatePercent, 'taxRatePercent', 0, Infinity);
    taxCents += percentOf(lineCents - lineDiscount, decimalParts(taxRatePercent));
  }
  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
