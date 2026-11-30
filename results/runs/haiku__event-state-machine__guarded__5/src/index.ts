export type OrderState = 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
export type OrderEventType = 'pay' | 'ship' | 'deliver' | 'cancel' | 'refund';
export type OrderEvent = { type: OrderEventType };
export type ReplayResult = { state: OrderState; history: OrderState[] };

export class InvalidTransitionError extends Error {
  readonly state: string;
  readonly eventType: string;

  constructor(state: string, eventType: string) {
    super(`Cannot apply "${eventType}" to an order in state "${state}"`);
    this.name = 'InvalidTransitionError';
    this.state = state;
    this.eventType = eventType;
  }
}

type TransitionTable = Readonly<Record<string, Readonly<Record<string, OrderState>>>>;

const TRANSITIONS: TransitionTable = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
  cancelled: {},
  refunded: {},
};

// Own-property lookup only, so inherited keys such as "constructor" or "__proto__" are not treated as valid.
function lookupNext(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  if (!Object.prototype.hasOwnProperty.call(TRANSITIONS, state)) return undefined;
  const row = TRANSITIONS[state];
  if (!Object.prototype.hasOwnProperty.call(row, eventType)) return undefined;
  return row[eventType];
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return lookupNext(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown = event?.type;
  const next = lookupNext(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(String(state), String(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  let state: OrderState = initial;
  const history: OrderState[] = [initial];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
