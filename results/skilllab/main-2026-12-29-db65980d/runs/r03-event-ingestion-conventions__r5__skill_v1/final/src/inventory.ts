/** Stock per sku, in memory. It does not check its arguments: handlers validate before they call it. */
export class Inventory {
  private readonly stock = new Map<string, number>();

  /** Units that can still be sold. A sku we have never seen has 0. */
  available(sku: string): number {
    return this.stock.get(sku) ?? 0;
  }

  /** Adds delivered units. */
  receive(sku: string, quantity: number): void {
    this.stock.set(sku, this.available(sku) + quantity);
  }

  /** Takes units out for an order. */
  reserve(sku: string, quantity: number): void {
    this.stock.set(sku, this.available(sku) - quantity);
  }
}
