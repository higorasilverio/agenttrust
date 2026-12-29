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
  assertPercent('taxPercent', taxPercent);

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
  assertWholeNumber('unitPriceCents', unitPriceCents, 0);
  assertWholeNumber('quantity', quantity, 1);
  assertPercent('discountPercent', discountPercent);

  const subtotalCents = unitPriceCents * quantity;
  const discountCents = percentOf(subtotalCents, discountPercent);
  const netCents = subtotalCents - discountCents;
  const taxCents = percentOf(netCents, taxPercent);

  return { subtotalCents, discountCents, netCents, taxCents, totalCents: netCents + taxCents };
}

/** Percentage of a non-negative whole amount of cents, rounded half up, using integer steps. */
function percentOf(cents: number, percent: number): number {
  const remainder = cents % 100;
  return ((cents - remainder) / 100) * percent + Math.floor((remainder * percent + 50) / 100);
}

function assertWholeNumber(name: string, value: number, min: number, max = Infinity): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    const range = max === Infinity ? `${min} or more` : `from ${min} to ${max}`;
    throw new RangeError(`${name} must be a whole number, ${range}; got ${value}`);
  }
}

function assertPercent(name: string, value: number): void {
  assertWholeNumber(name, value, 0, 100);
}
