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

/** Exact decimal value of a number: value = digits / 10^scale. */
function toDecimal(x: number): { digits: bigint; scale: number } {
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x));
  if (!m) throw new RangeError(`not a finite non-negative number: ${x}`);
  const frac = m[2] ?? '';
  const exp = m[3] ? Number(m[3]) : 0;
  let digits = BigInt(m[1] + frac);
  let scale = frac.length - exp;
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { digits, scale };
}

/** n / d rounded half up to an integer. Requires n >= 0 and d > 0. */
function roundHalfUpDiv(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

function invalid(message: string): never {
  throw new RangeError(message);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    invalid(`discountPercent must be between 0 and 100, got ${discountPercent}`);
  }
  const discountRate = toDecimal(discountPercent);
  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      invalid(`unitPrice must be a non-negative number, got ${item.unitPrice}`);
    }
    const price = toDecimal(item.unitPrice);
    if (price.scale > 2) {
      invalid(`unitPrice must have at most 2 decimal places, got ${item.unitPrice}`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      invalid(`quantity must be a non-negative integer, got ${item.quantity}`);
    }
    const taxPercent = item.taxRatePercent ?? 0;
    if (!Number.isFinite(taxPercent) || taxPercent < 0) {
      invalid(`taxRatePercent must be a non-negative number, got ${taxPercent}`);
    }
    const taxRate = toDecimal(taxPercent);

    const lineCents = roundHalfUpDiv(
      price.digits * BigInt(item.quantity) * 100n,
      10n ** BigInt(price.scale),
    );
    const lineDiscount = roundHalfUpDiv(
      lineCents * discountRate.digits,
      100n * 10n ** BigInt(discountRate.scale),
    );
    const taxable = lineCents - lineDiscount;
    const lineTax = roundHalfUpDiv(taxable * taxRate.digits, 100n * 10n ** BigInt(taxRate.scale));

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
