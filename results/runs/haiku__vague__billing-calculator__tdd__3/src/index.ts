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

const EPSILON = 1e-6;

/** Converts a dollar amount with at most 2 decimal places into whole cents. */
function dollarsToCents(dollars: number, label: string): number {
  if (!Number.isFinite(dollars) || dollars < 0) {
    throw new RangeError(`${label} must be a finite number >= 0`);
  }
  const scaled = dollars * 100;
  const cents = Math.round(scaled);
  if (Math.abs(scaled - cents) > EPSILON) {
    throw new RangeError(`${label} must have at most 2 decimal places`);
  }
  return cents;
}

/** Converts a percentage with at most 2 decimal places into hundredths of a percent. */
function percentToHundredths(percent: number, label: string, min: number, max: number): number {
  if (!Number.isFinite(percent) || percent < min || percent > max) {
    throw new RangeError(`${label} must be a finite number between ${min} and ${max}`);
  }
  const scaled = percent * 100;
  const hundredths = Math.round(scaled);
  if (Math.abs(scaled - hundredths) > EPSILON) {
    throw new RangeError(`${label} must have at most 2 decimal places`);
  }
  return hundredths;
}

/**
 * amount * percent / 100, rounded half up to the cent.
 * `amountCents` is a non-negative integer; `hundredths` is percent * 100.
 * Computed in integers: floor(n / 10000 + 1/2) = floor((2n + 10000) / 20000).
 */
function portionCents(amountCents: number, hundredths: number): number {
  const doubled = 2 * amountCents * hundredths + 10000;
  if (!Number.isSafeInteger(doubled)) {
    throw new RangeError('line amount is too large');
  }
  return Math.floor(doubled / 20000);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  const discountHundredths = percentToHundredths(
    options.discountPercent ?? 0,
    'discountPercent',
    0,
    100,
  );

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError('each item must be an object');
    }
    const unitCents = dollarsToCents(item.unitPrice, 'unitPrice');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be an integer >= 0');
    }
    const taxHundredths = percentToHundredths(
      item.taxRatePercent ?? 0,
      'taxRatePercent',
      0,
      Infinity,
    );

    const lineCents = unitCents * item.quantity;
    if (!Number.isSafeInteger(lineCents)) {
      throw new RangeError('line amount is too large');
    }

    const lineDiscount = portionCents(lineCents, discountHundredths);
    const taxableCents = lineCents - lineDiscount;
    const lineTax = portionCents(taxableCents, taxHundredths);

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  return {
    subtotalCents,
    discountCents,
    taxCents,
    totalCents: subtotalCents - discountCents + taxCents,
  };
}
