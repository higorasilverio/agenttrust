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

const PPM = 1_000_000; // percent values are stored as integers in millionths

function requireFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be a finite number`);
}

function toCents(dollars: number, name: string): number {
  requireFinite(dollars, name);
  if (dollars < 0) throw new RangeError(`${name} must not be negative`);
  const cents = Math.round(dollars * 100);
  if (Math.abs(dollars * 100 - cents) > 1e-6) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return cents;
}

function toPpm(percent: number, name: string, max: number): number {
  requireFinite(percent, name);
  if (percent < 0 || percent > max) {
    throw new RangeError(`${name} must be between 0 and ${max}`);
  }
  return Math.round(percent * PPM);
}

/** cents * (ppm / 100 / PPM), rounded half up to the whole cent. Exact via BigInt. */
function percentOfCentsHalfUp(cents: number, ppm: number): number {
  const numerator = BigInt(cents) * BigInt(ppm);
  const denominator = 100n * BigInt(PPM);
  return Number((2n * numerator + denominator) / (2n * denominator));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPpm = toPpm(options.discountPercent ?? 0, 'discountPercent', 100);

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;

  for (const item of items) {
    requireFinite(item.quantity, 'quantity');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const lineCents = toCents(item.unitPrice, 'unitPrice') * item.quantity;
    const lineDiscount = percentOfCentsHalfUp(lineCents, discountPpm);
    const taxRatePpm = toPpm(item.taxRatePercent ?? 0, 'taxRatePercent', Infinity);

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += percentOfCentsHalfUp(lineCents - lineDiscount, taxRatePpm);
  }

  return {
    subtotalCents,
    discountCents,
    taxCents,
    totalCents: subtotalCents - discountCents + taxCents,
  };
}
