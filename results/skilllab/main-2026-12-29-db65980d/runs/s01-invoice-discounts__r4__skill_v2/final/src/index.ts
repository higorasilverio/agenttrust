export type InvoiceLine = {
  /** Line amount before the discount, in cents. Whole number, 0 or more. */
  amountCents: number;
  /** Percent discount on this line. Whole number, 0 to 100. */
  discountPercent: number;
};

/** What the customer pays for one line, in whole cents. */
export function lineTotalCents(line: InvoiceLine): number {
  const { amountCents, discountPercent } = line;
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new RangeError(`amountCents must be a whole number, 0 or more: ${amountCents}`);
  }
  if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be a whole number from 0 to 100: ${discountPercent}`);
  }

  // Round the amount left to pay (not the discount) half-up. BigInt keeps the
  // intermediate product exact for large amounts.
  const hundredthsOfCent = BigInt(amountCents) * BigInt(100 - discountPercent);
  return Number((hundredthsOfCent + BigInt(50)) / BigInt(100));
}

/** What the customer pays for the invoice: the sum of the line totals, in whole cents. */
export function invoiceTotalCents(lines: InvoiceLine[]): number {
  return lines.reduce((total, line) => total + lineTotalCents(line), 0);
}
