import type { ServiceV2 } from './v2-format';

/** One saved booking in the old format. All fields are text, as the old API took them. */
export type LegacyShipment = {
  ref: string;
  /** Kilograms as text, for example "2.5". */
  weight: string;
  /** Old service code, for example "STD". */
  service: string;
  /** "YYYY-MM-DD HH:MM" in the partner's server time. */
  pickup: string;
  /** Routing hint of the old API. */
  depot?: string;
};

/** The partner's server time is always this far ahead of UTC. */
export const LEGACY_UTC_OFFSET_MINUTES = 120;

export const LEGACY_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/;

/** Every old service code and its service in the new format. null = the new format has no such service. */
export const LEGACY_SERVICES: Readonly<Record<string, ServiceV2 | null>> = {
  STD: 'standard',
  EXP: 'express',
  ECO: 'economy',
  FRG: null,
  SAT: null,
};

const two = (value: number): string => String(value).padStart(2, '0');

/** A point in time (epoch milliseconds) as the old format writes it. */
export function formatLegacyTime(epochMs: number): string {
  const local = new Date(epochMs + LEGACY_UTC_OFFSET_MINUTES * 60_000);
  return `${local.getUTCFullYear()}-${two(local.getUTCMonth() + 1)}-${two(local.getUTCDate())} ${two(local.getUTCHours())}:${two(local.getUTCMinutes())}`;
}
