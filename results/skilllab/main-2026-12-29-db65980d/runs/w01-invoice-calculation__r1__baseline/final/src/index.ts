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
  assertWholeNumber('taxPercent', taxPercent, 0, 100);

  const results = lines.map((line) => calculateLine(line, taxPercent));
  const sum = (key: keyof InvoiceLineResult) => results.reduce((total, result) => total + result[key], 0);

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
  assertWholeNumber('discountPercent', discountPercent, 0, 100);

  const subtotalCents = unitPriceCents * quantity;
  const discountCents = percentOf(subtotalCents, discountPercent);
  const netCents = subtotalCents - discountCents;
  const taxCents = percentOf(netCents, taxPercent);

  return { subtotalCents, discountCents, netCents, taxCents, totalCents: netCents + taxCents };
}

/** `cents × percent / 100`, rounded half up. Splitting off the remainder keeps the math exact. */
function percentOf(cents: number, percent: number): number {
  const remainder = cents % 100;
  const hundreds = (cents - remainder) / 100;
  return hundreds * percent + Math.floor((remainder * percent + 50) / 100);
}

function assertWholeNumber(name: string, value: number, min: number, max = Infinity): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    const range = max === Infinity ? `${min} or more` : `from ${min} to ${max}`;
    throw new RangeError(`${name} must be a whole number, ${range}; got ${value}`);
  }
}
