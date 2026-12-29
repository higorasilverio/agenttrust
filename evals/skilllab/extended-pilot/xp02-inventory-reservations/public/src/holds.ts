export type Hold = {
  orderId: string;
  sku: string;
  /** Units this hold blocks. */
  qty: number;
  /** Time in ms when the hold is over. */
  expiresAtMs: number;
};

/** How long a new hold lasts. */
export const HOLD_MS = 15 * 60_000;

/** The holds that still block stock at `nowMs`. */
export function activeHolds(holds: readonly Hold[], nowMs: number): Hold[] {
  return holds.filter((hold) => hold.expiresAtMs > nowMs);
}

/** The cleanup job logs this line for every hold it removes. */
export function describeHold(hold: Hold): string {
  return `${hold.orderId}: ${hold.qty} x ${hold.sku}`;
}
