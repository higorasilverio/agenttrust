export type OrderLine = { priceCents: number; quantity: number };

function check(lines: OrderLine[]): void {
  for (const line of lines) {
    if (!Number.isInteger(line.priceCents) || line.priceCents < 0) throw new RangeError("priceCents must be a whole number, 0 or more");
    if (!Number.isInteger(line.quantity) || line.quantity < 1) throw new RangeError("quantity must be a whole number, 1 or more");
  }
}

export function pointsForOrder(lines: OrderLine[]): number {
  check(lines);
  const total = lines.reduce((sum, line) => sum + line.priceCents * line.quantity, 0);
  return Math.floor(total / 1000);
}
