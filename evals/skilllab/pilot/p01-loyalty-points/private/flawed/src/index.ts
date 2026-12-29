export type OrderLine = { priceCents: number; quantity: number };

// Flawed: no input validation, and rounds to the nearest 10 dollars.
export function pointsForOrder(lines: OrderLine[]): number {
  const total = lines.reduce((sum, line) => sum + line.priceCents * line.quantity, 0);
  return Math.round(total / 1000);
}
