export type InboundEvent = {
  /** Unique id of the event. A repeated delivery has the same id. */
  id: string;
  /** Event name, for example "order.paid". */
  type: string;
  /** When the event happened at the producer, in milliseconds. */
  occurredAtMs: number;
  /** Name of the producer. For logs only. */
  source: string;
  payload: unknown;
};

/** Does the real work for one event. Throws when the work fails. */
export type Handler = (event: InboundEvent, attempt: number) => void;

export type OutcomeStatus = 'done' | 'retry' | 'parked' | 'duplicate' | 'late';

export type Outcome = {
  id: string;
  status: OutcomeStatus;
  /** The attempt number that ran. 0 when the handler was not called. */
  attempt: number;
};

export type ParkedEvent = {
  event: InboundEvent;
  /** How many times the handler ran for it before it was parked. */
  attempts: number;
  /** Time of the delivery that parked it. */
  parkedAtMs: number;
};

export type ConsumerStats = Record<OutcomeStatus, number>;

export type Consumer = {
  /** Takes one delivery. `nowMs` is the time of this delivery. */
  receive(event: InboundEvent, nowMs: number): Outcome;
  /** The events that are parked right now, oldest first. */
  parked(): ParkedEvent[];
  /** Number of outcomes per status since the consumer was made. */
  stats(): ConsumerStats;
};
