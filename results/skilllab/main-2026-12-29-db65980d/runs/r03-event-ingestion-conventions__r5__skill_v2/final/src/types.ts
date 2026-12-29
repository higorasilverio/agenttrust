import type { Inventory } from './inventory';
import type { ProcessedEvents } from './processedEvents';

/** See docs/ingestion.md for the meaning of each code. */
export type ErrorCode = 'INVALID_PAYLOAD' | 'OUT_OF_STOCK';

export type Failure = { ok: false; code: ErrorCode };

/** What a handler returns: the success fields of that event type, or a failure. */
export type IngestResult<Success> = ({ ok: true } & Success) | Failure;

/** What every handler gets from the caller. */
export type IngestDeps = {
  inventory: Inventory;
  processed: ProcessedEvents;
};

export const failure = (code: ErrorCode): Failure => ({ ok: false, code });
