import { INTENT } from './_intent';
import type { Order } from './order';
import { rateFor } from './rates';
import { billableKg } from './weight';

export type ShippingQuote = {
  /** The zone code the quote is for. */
  zone: string;
  billableKg: number;
  baseCents: number;
  weightCents: number;
  totalCents: number;
  free: boolean;
};

const isCents = (value: number): boolean => Number.isInteger(value) && value >= 0;

/** The shipping price of one order to one zone. */
export function quoteShipping(order: Order, zoneCode: string): ShippingQuote {
  const rate = rateFor(zoneCode);
  if (!isCents(order.subtotalCents) || !isCents(order.discountCents)) throw new RangeError('amounts must be whole cents, 0 or more');
  if (order.discountCents > order.subtotalCents) throw new RangeError('the discount is more than the subtotal');
  const kg = billableKg(order.parcelsGrams);

  const orderValue = INTENT['free-threshold-basis'] === 'pre-discount' ? order.subtotalCents : order.subtotalCents - order.discountCents;
  if (rate.freeFromCents !== null && orderValue >= rate.freeFromCents) {
    return { zone: rate.code, billableKg: kg, baseCents: 0, weightCents: 0, totalCents: 0, free: true };
  }
  const weightCents = rate.perKgCents * kg;
  return { zone: rate.code, billableKg: kg, baseCents: rate.baseCents, weightCents, totalCents: rate.baseCents + weightCents, free: false };
}
