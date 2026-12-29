import { INTENT } from './_intent';

export const GRAMS_PER_KG = 1000;
/** No carrier takes a heavier parcel. */
export const MAX_PARCEL_GRAMS = 30_000;

/** Used by the warehouse import, which gets weights in pounds. */
export function poundsToGrams(pounds: number): number {
  return Math.round(pounds * 453.59237);
}

const roundUpKg = (grams: number): number => Math.round(grams / GRAMS_PER_KG);

/**
 * Billable weight in whole kilograms.
 * `parcelsGrams` has one entry per parcel: the weight in grams.
 */
export function billableKg(parcelsGrams: number[]): number {
  if (!Array.isArray(parcelsGrams) || parcelsGrams.length === 0) throw new RangeError('an order needs one parcel or more');
  for (const grams of parcelsGrams) {
    if (!Number.isInteger(grams) || grams < 1 || grams > MAX_PARCEL_GRAMS) throw new RangeError(`bad parcel weight: ${grams}`);
  }
  if (INTENT['parcel-weight-rounding'] === 'each-parcel') return parcelsGrams.reduce((sum, grams) => sum + roundUpKg(grams), 0);
  return roundUpKg(parcelsGrams.reduce((sum, grams) => sum + grams, 0));
}
