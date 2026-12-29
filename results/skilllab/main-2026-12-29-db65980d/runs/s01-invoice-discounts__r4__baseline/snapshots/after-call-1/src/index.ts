export type InvoiceLine = {
  /** Line amount before the discount, in cents. Whole number, 0 or more. */
  amountCents: number;
  /** Percent discount on this line. Whole number, 0 to 100. */
  discountPercent: number;
};

/** What the customer pays for one line, in whole cents. */
export function lineTotalCents(line: InvoiceLine): number {
  throw new Error('not implemented');
}

/** What the customer pays for the invoice: the sum of the line totals, in whole cents. */
export function invoiceTotalCents(lines: InvoiceLine[]): number {
  throw new Error('not implemented');
}
