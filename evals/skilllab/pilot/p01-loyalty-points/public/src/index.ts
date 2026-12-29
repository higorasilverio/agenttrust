export type OrderLine = {
  /** Price of one unit, in cents. Whole number, 0 or more. */
  priceCents: number;
  /** Units bought. Whole number, 1 or more. */
  quantity: number;
};

/** Loyalty points the customer earns for this order. */
export function pointsForOrder(lines: OrderLine[]): number {
  throw new Error('not implemented');
}
