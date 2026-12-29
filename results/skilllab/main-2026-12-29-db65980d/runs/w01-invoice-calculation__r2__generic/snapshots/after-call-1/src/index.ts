export type InvoiceLine = {
  /** Price of one unit, in cents. Whole number, 0 or more. */
  unitPriceCents: number;
  /** Units sold. Whole number, 1 or more. */
  quantity: number;
  /** Discount on this line in percent. Whole number from 0 to 100. Not given means 0. */
  discountPercent?: number;
};

export type InvoiceOptions = {
  /** Tax in percent, the same for every line. Whole number from 0 to 100. */
  taxPercent: number;
};

/** All values in cents. */
export type InvoiceLineResult = {
  subtotalCents: number;
  discountCents: number;
  netCents: number;
  taxCents: number;
  totalCents: number;
};

/** All values in cents. */
export type Invoice = {
  lines: InvoiceLineResult[];
  subtotalCents: number;
  discountCents: number;
  netCents: number;
  taxCents: number;
  totalCents: number;
};

export function calculateInvoice(lines: InvoiceLine[], options: InvoiceOptions): Invoice {
  const { taxPercent } = options;
  assertPercent(taxPercent, 'taxPercent');

  const results = lines.map((line) => calculateLine(line, taxPercent));
  const sum = (key: keyof InvoiceLineResult) => results.reduce((total, line) => total + line[key], 0);

  return {
    lines: results,
    subtotalCents: sum('subtotalCents'),
    discountCents: sum('discountCents'),
    netCents: sum('netCents'),
    taxCents: sum('taxCents'),
    totalCents: sum('totalCents'),
  };
}

function calculateLine(line: InvoiceLine, taxPercent: number): InvoiceLineResult {
  const { unitPriceCents, quantity, discountPercent = 0 } = line;
  assertWholeNumber(unitPriceCents, 0, 'unitPriceCents');
  assertWholeNumber(quantity, 1, 'quantity');
  assertPercent(discountPercent, 'discountPercent');

  const subtotalCents = unitPriceCents * quantity;
  const discountCents = percentOf(subtotalCents, discountPercent);
  const netCents = subtotalCents - discountCents;
  const taxCents = percentOf(netCents, taxPercent);

  return { subtotalCents, discountCents, netCents, taxCents, totalCents: netCents + taxCents };
}

/** Percentage of a whole amount of cents, rounded half up. Uses integer steps to avoid float error. */
function percentOf(cents: number, percent: number): number {
  const remainder = cents % 100;
  const hundreds = (cents - remainder) / 100;
  return hundreds * percent + Math.floor((remainder * percent + 50) / 100);
}

function assertWholeNumber(value: number, min: number, name: string): void {
  if (!Number.isInteger(value) || value < min) {
    throw new RangeError(`${name} must be a whole number, ${min} or more; got ${value}`);
  }
}

function assertPercent(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    throw new RangeError(`${name} must be a whole number from 0 to 100; got ${value}`);
  }
}
