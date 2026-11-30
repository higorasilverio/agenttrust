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
 * Converts a finite, non-negative JS number to an exact rational using its
 * shortest decimal representation (so 8.25 becomes 825/100, not a binary float).
 */
function toRational(value: number, name: string): Rational {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} has an unsupported format`);
  }
  const [, intPart, fracPart = '', expPart = '0'] = match;
  let num = BigInt(intPart + fracPart);
  let den = 10n ** BigInt(fracPart.length);
  const exp = Number(expPart);
  if (exp >= 0) {
    num *= 10n ** BigInt(exp);
  } else {
    den *= 10n ** BigInt(-exp);
  }
  return { num, den };
}

/** Rounds a non-negative rational to the nearest integer, halves going up. */
function roundHalfUp({ num, den }: Rational): bigint {
  return (2n * num + den) / (2n * den);
}

/** Converts a dollar amount to exact cents; rejects more than 2 decimal places. */
function dollarsToCents(unitPrice: number): bigint {
  const r = toRational(unitPrice, 'unitPrice');
  const scaled = r.num * 100n;
  if (scaled % r.den !== 0n) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return scaled / r.den;
}

/** Computes `amount * percent / 100` as an exact rational. */
function percentOf(amountCents: bigint, percent: Rational): Rational {
  return {
    num: amountCents * percent.num,
    den: percent.den * 100n,
  };
}

/**
 * Calculates an invoice in whole cents.
 *
 * For each line: the line gross is unitPrice * quantity, the invoice discount is
 * applied to that gross, and tax is charged on the discounted amount at the line's
 * own rate. Discount and tax are each rounded half up to the cent per line, and
 * the line results are summed, matching the accounting system.
 *
 * @throws {RangeError} on invalid input.
 */
export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountRate = toRational(discountPercent, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const unitCents = dollarsToCents(item.unitPrice);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxRatePercent = item.taxRatePercent ?? 0;
    const taxRate = toRational(taxRatePercent, 'taxRatePercent');

    const grossCents = unitCents * BigInt(item.quantity);
    const lineDiscount = roundHalfUp(percentOf(grossCents, discountRate));
    const discounted = grossCents - lineDiscount;
    const lineTax = roundHalfUp(percentOf(discounted, taxRate));

    subtotalCents += grossCents;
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
