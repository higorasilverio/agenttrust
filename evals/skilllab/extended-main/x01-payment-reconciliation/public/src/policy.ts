/** A mismatch up to this many cents is a small mismatch. Finance owns this number. */
export const TOLERANCE_CENTS = 50;

/** The month-close job flags bank lines older than this. Matching does not use it. */
export const STALE_AFTER_DAYS = 45;
