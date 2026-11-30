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

// The single source of truth for valid transitions (from SPEC.md).
const TRANSITIONS: Readonly<Record<OrderState, Readonly<Partial<Record<OrderEventType, OrderState>>>>> = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
  cancelled: {},
  refunded: {},
};

// Own-property lookup only, so inherited keys such as "constructor" or "__proto__"
// are never treated as valid states or events. Input may come from outside at runtime.
function lookupNext(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  if (!Object.prototype.hasOwnProperty.call(TRANSITIONS, state)) return undefined;
  const row = TRANSITIONS[state as OrderState];
  if (!Object.prototype.hasOwnProperty.call(row, eventType)) return undefined;
  return row[eventType as OrderEventType];
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  try {
    return lookupNext(state, eventType) !== undefined;
  } catch {
    return false;
  }
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown = event !== null && typeof event === 'object' ? event.type : undefined;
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
