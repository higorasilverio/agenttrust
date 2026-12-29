/** `percent` percent of an amount in cents, as an exact fraction. No rounding. */
export function percentOf(amountCents: number, percent: number): number {
  return (amountCents * percent) / 100;
}

/** Rounds to whole cents. Half a cent or more goes up, less goes down. For amounts of 0 or more. */
export function roundHalfUp(cents: number): number {
  return Math.floor(cents + 0.5);
}

/** Cents as text for mails and PDFs, for example 1490 -> "14.90". */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
