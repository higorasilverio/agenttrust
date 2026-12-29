export type ZoneRate = {
  code: string;
  /** Fee of every paid shipment, in cents. */
  baseCents: number;
  /** Fee per billable kilogram, in cents. */
  perKgCents: number;
  /** Free shipping starts here, in cents. null = this zone never ships free. */
  freeFromCents: number | null;
};

export const ZONES: readonly ZoneRate[] = [
  { code: 'domestic', baseCents: 490, perKgCents: 120, freeFromCents: 5000 },
  { code: 'regional', baseCents: 890, perKgCents: 210, freeFromCents: 9000 },
  { code: 'remote', baseCents: 1490, perKgCents: 340, freeFromCents: null },
];

/** The rate of one zone. Throws a RangeError for an unknown code. */
export function rateFor(zoneCode: string): ZoneRate {
  const rate = ZONES.find((zone) => zone.code === zoneCode);
  if (!rate) throw new RangeError(`unknown zone: ${zoneCode}`);
  return rate;
}

/** Cents as text for the checkout page, for example 1490 -> "14.90". */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
