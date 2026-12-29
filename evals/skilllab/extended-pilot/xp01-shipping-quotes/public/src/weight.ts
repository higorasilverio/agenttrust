export const GRAMS_PER_KG = 1000;
/** No carrier takes a heavier parcel. */
export const MAX_PARCEL_GRAMS = 30_000;

/** Used by the warehouse import, which gets weights in pounds. */
export function poundsToGrams(pounds: number): number {
  return Math.round(pounds * 453.59237);
}

/**
 * Billable weight in whole kilograms.
 * `parcelsGrams` has one entry per parcel: the weight in grams.
 */
export function billableKg(parcelsGrams: number[]): number {
  throw new Error('not implemented');
}
