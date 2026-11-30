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

// The single place that decides which order events are valid.
// Anything not listed here is forbidden.
const TRANSITIONS: Readonly<Record<OrderState, Readonly<Partial<Record<OrderEventType, OrderState>>>>> = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
  cancelled: {},
  refunded: {},
};

function hasOwnKey(obj: object, key: unknown): key is string {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
}

// Looks up the next state, returning undefined for any invalid input.
// Never throws: input may be arbitrary data from the external queue.
function lookupNext(state: unknown, eventType: unknown): OrderState | undefined {
  if (!hasOwnKey(TRANSITIONS, state)) return undefined;
  const row: Partial<Record<string, OrderState>> = TRANSITIONS[state as OrderState];
  if (!hasOwnKey(row, eventType)) return undefined;
  return row[eventType];
}

// Reads event.type without trusting the shape of the event.
function readEventType(event: unknown): unknown {
  if (typeof event !== 'object' || event === null) return undefined;
  try {
    return (event as { type?: unknown }).type;
  } catch {
    return undefined;
  }
}

// Renders an arbitrary value for an error message without throwing.
function describe(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return typeof value === 'symbol' ? value.toString() : String(value);
  } catch {
    return `<${typeof value}>`;
  }
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  try {
    return lookupNext(state, eventType) !== undefined;
  } catch {
    return false;
  }
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType = readEventType(event);
  const next = lookupNext(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!hasOwnKey(TRANSITIONS, initial)) {
    throw new InvalidTransitionError(describe(initial), '(start)');
  }
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(describe(initial), describe(events));
  }
  let state: OrderState = initial;
  const history: OrderState[] = [initial];
  // Iterate by index so holes in a sparse array are validated like any other invalid event.
  for (let i = 0; i < events.length; i++) {
    state = transition(state, events[i] as OrderEvent);
    history.push(state);
  }
  return { state, history };
}
