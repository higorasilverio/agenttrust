import type { LegacyShipment } from './legacy-format';
import type { ShipmentV2 } from './v2-format';

export type SkipReason = 'duplicate' | 'unsupported_service' | 'invalid_record';

export type SkippedRecord = {
  /** Position in the input. The first record is 0. */
  index: number;
  /** The old ref, as it was given. */
  ref: string;
  reason: SkipReason;
};

export type MigrationResult = {
  shipments: ShipmentV2[];
  skipped: SkippedRecord[];
};

/** Turns saved old-format bookings into the new format. */
export function migrateBatch(records: LegacyShipment[]): MigrationResult {
  throw new Error('not implemented');
}
