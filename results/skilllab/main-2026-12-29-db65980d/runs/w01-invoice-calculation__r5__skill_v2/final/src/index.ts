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

  const invoice: Invoice = {
    lines: [],
    subtotalCents: 0,
    discountCents: 0,
    netCents: 0,
    taxCents: 0,
    totalCents: 0,
  };

  for (const { unitPriceCents, quantity, discountPercent = 0 } of lines) {
    assertWholeAtLeast(unitPriceCents, 0, 'unitPriceCents');
    assertWholeAtLeast(quantity, 1, 'quantity');
    assertPercent(discountPercent, 'discountPercent');

    const subtotalCents = unitPriceCents * quantity;
    const discountCents = percentOf(subtotalCents, discountPercent);
    const netCents = subtotalCents - discountCents;
    const taxCents = percentOf(netCents, taxPercent);
    const totalCents = netCents + taxCents;

    invoice.lines.push({ subtotalCents, discountCents, netCents, taxCents, totalCents });
    invoice.subtotalCents += subtotalCents;
    invoice.discountCents += discountCents;
    invoice.netCents += netCents;
    invoice.taxCents += taxCents;
    invoice.totalCents += totalCents;
  }

  return invoice;
}

/** Percentage of a non-negative cent amount, rounded half up to whole cents. */
function percentOf(cents: number, percent: number): number {
  // Split off whole hundreds so the intermediate product stays exact for large amounts.
  const remainder = cents % 100;
  const hundreds = (cents - remainder) / 100;
  return hundreds * percent + Math.floor((remainder * percent + 50) / 100);
}

function assertWholeAtLeast(value: number, min: number, name: string): void {
  if (!Number.isInteger(value) || value < min) {
    throw new RangeError(`${name} must be a whole number, ${min} or more; got ${value}`);
  }
}

function assertPercent(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    throw new RangeError(`${name} must be a whole number from 0 to 100; got ${value}`);
  }
}
