import type { LegacyShipment } from './legacy-format';

/** The old API took this many lines per call. */
export const LEGACY_LINES_PER_CALL = 50;

/** One line of the old API. The partner reads it by position. */
export function buildLegacyLine(shipment: LegacyShipment): string {
  return [shipment.ref, shipment.weight, shipment.service, shipment.pickup, shipment.depot ?? ''].join('|');
}

/** Splits a list into the calls the old API needs. */
export function splitForLegacyApi(shipments: LegacyShipment[]): LegacyShipment[][] {
  const calls: LegacyShipment[][] = [];
  for (let start = 0; start < shipments.length; start += LEGACY_LINES_PER_CALL) calls.push(shipments.slice(start, start + LEGACY_LINES_PER_CALL));
  return calls;
}
