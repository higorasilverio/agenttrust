export type InvoiceLine = { amountCents: number; discountPercent: number };

function check(line: InvoiceLine): void {
  if (!Number.isInteger(line.amountCents) || line.amountCents < 0) throw new RangeError("amountCents must be a whole number, 0 or more");
  if (!Number.isInteger(line.discountPercent) || line.discountPercent < 0 || line.discountPercent > 100) throw new RangeError("discountPercent must be a whole number from 0 to 100");
}

// The exact discount is taken off. What is left to pay is rounded half-up to whole cents.
export function lineTotalCents(line: InvoiceLine): number {
  check(line);
  return Math.floor((line.amountCents * (100 - line.discountPercent) + 50) / 100);
}

export function invoiceTotalCents(lines: InvoiceLine[]): number {
  return lines.reduce((sum, line) => sum + lineTotalCents(line), 0);
}
