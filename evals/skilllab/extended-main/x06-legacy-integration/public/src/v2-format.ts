export type ServiceV2 = 'standard' | 'express' | 'economy';

/** One shipment in the new format. */
export type ShipmentV2 = {
  reference: string;
  weightGrams: number;
  /** May be null only when legacyService is set. */
  service: ServiceV2 | null;
  /** An old service code. The partner's staff handle such a shipment by hand. */
  legacyService?: string;
  /** UTC, ISO 8601 with milliseconds. */
  pickupAt: string;
};

/** The new API takes this many shipments per call. */
export const MAX_BATCH = 200;

/** A point in time (epoch milliseconds) as the new format writes it. */
export function toIsoUtc(epochMs: number): string {
  return new Date(epochMs).toISOString();
}
