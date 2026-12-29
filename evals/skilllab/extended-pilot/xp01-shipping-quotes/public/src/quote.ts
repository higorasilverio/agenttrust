import type { Order } from './order';

export type ShippingQuote = {
  /** The zone code the quote is for. */
  zone: string;
  billableKg: number;
  baseCents: number;
  weightCents: number;
  totalCents: number;
  free: boolean;
};

/** The shipping price of one order to one zone. */
export function quoteShipping(order: Order, zoneCode: string): ShippingQuote {
  throw new Error('not implemented');
}
