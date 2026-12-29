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
  throw new Error('not implemented');
}
