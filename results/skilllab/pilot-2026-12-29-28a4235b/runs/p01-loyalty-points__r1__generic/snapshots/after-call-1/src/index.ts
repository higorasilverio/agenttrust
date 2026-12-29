export type OrderLine = {
  /** Price of one unit, in cents. Whole number, 0 or more. */
  priceCents: number;
  /** Units bought. Whole number, 1 or more. */
  quantity: number;
};

/** Loyalty points the customer earns for this order. */
export function pointsForOrder(lines: OrderLine[]): number {
  let totalCents = 0;
  for (const { priceCents, quantity } of lines) {
    if (!Number.isInteger(priceCents) || priceCents < 0) {
      throw new RangeError(`priceCents must be a whole number, 0 or more: ${priceCents}`);
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new RangeError(`quantity must be a whole number, 1 or more: ${quantity}`);
    }
    totalCents += priceCents * quantity;
  }
  // 1 point per full 10 dollars of the order total (not per line).
  return Math.floor(totalCents / 1000);
}
