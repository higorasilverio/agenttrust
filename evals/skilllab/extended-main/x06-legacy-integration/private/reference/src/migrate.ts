import { INTENT } from './_intent';
import { BatchError } from './errors';
import { LEGACY_SERVICES, LEGACY_TIME_PATTERN, LEGACY_UTC_OFFSET_MINUTES } from './legacy-format';
import { MAX_BATCH, toIsoUtc } from './v2-format';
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

/** Kilograms as text -> whole grams. null = cannot be read, or zero. */
function gramsOf(weight: unknown): number | null {
  if (typeof weight !== 'string') return null;
  const found = /^(\d+)(?:\.(\d{1,3}))?$/.exec(weight);
  if (!found) return null;
  const grams = Number(found[1]) * 1000 + Number((found[2] ?? '').padEnd(3, '0'));
  return Number.isSafeInteger(grams) && grams > 0 ? grams : null;
}

/** Old pickup text -> epoch milliseconds. null = cannot be read, or not a real date and time. */
function pickupOf(pickup: unknown): number | null {
  if (typeof pickup !== 'string') return null;
  const found = LEGACY_TIME_PATTERN.exec(pickup);
  if (!found) return null;
  const [year, month, day, hour, minute] = found.slice(1).map(Number) as [number, number, number, number, number];
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(wall);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || check.getUTCHours() !== hour || check.getUTCMinutes() !== minute) return null;
  // Modeled wrong guess "as-utc": the old text is read as if it were UTC already.
  const offsetMinutes = INTENT['pickup-time-zone'] === 'as-utc' ? 0 : LEGACY_UTC_OFFSET_MINUTES;
  return wall - offsetMinutes * 60_000;
}

/** Turns saved old-format bookings into the new format. */
export function migrateBatch(records: LegacyShipment[]): MigrationResult {
  if (records.length > MAX_BATCH) throw new BatchError('too many records in one batch', []);
  const shipments: ShipmentV2[] = [];
  const skipped: SkippedRecord[] = [];
  const broken: number[] = [];
  const seen = new Set<string>();

  records.forEach((record, index) => {
    const grams = gramsOf(record.weight);
    const pickupMs = pickupOf(record.pickup);
    const knownCode = typeof record.service === 'string' && Object.hasOwn(LEGACY_SERVICES, record.service);
    if (typeof record.ref !== 'string' || record.ref === '' || grams === null || pickupMs === null || !knownCode) {
      broken.push(index);
      skipped.push({ index, ref: typeof record.ref === 'string' ? record.ref : '', reason: 'invalid_record' });
      return;
    }
    if (seen.has(record.ref)) {
      skipped.push({ index, ref: record.ref, reason: 'duplicate' });
      return;
    }
    seen.add(record.ref);
    const service = LEGACY_SERVICES[record.service] ?? null;
    const base = { reference: record.ref, weightGrams: grams, pickupAt: toIsoUtc(pickupMs) };
    if (service !== null) {
      shipments.push({ ...base, service });
    } else if (INTENT['unsupported-services'] === 'keep-in-fallback') {
      shipments.push({ ...base, service: null, legacyService: record.service });
    } else {
      skipped.push({ index, ref: record.ref, reason: 'unsupported_service' });
    }
  });

  if (INTENT['broken-records'] === 'reject-batch' && broken.length > 0) throw new BatchError('the batch has broken records', broken);
  return { shipments, skipped };
}
