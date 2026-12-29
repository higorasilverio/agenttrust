export type InvoiceLine = { amountCents: number; discountPercent: number };

// Flawed: the line keeps fractions of a cent and only the invoice total is rounded. No input validation.
export function lineTotalCents(line: InvoiceLine): number {
  return line.amountCents * (1 - line.discountPercent / 100);
}

export function invoiceTotalCents(lines: InvoiceLine[]): number {
  return Math.round(lines.reduce((sum, line) => sum + lineTotalCents(line), 0));
}
