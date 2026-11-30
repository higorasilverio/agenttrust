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

const STATES: readonly OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const EVENT_TYPES: readonly OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

// Allowed transitions: state -> event type -> next state.
// Anything not listed here is invalid.
const TRANSITIONS: Readonly<Record<OrderState, Readonly<Partial<Record<OrderEventType, OrderState>>>>> = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
  cancelled: {},
  refunded: {},
};

function isOrderState(value: unknown): value is OrderState {
  return typeof value === 'string' && (STATES as readonly string[]).includes(value);
}

function isOrderEventType(value: unknown): value is OrderEventType {
  return typeof value === 'string' && (EVENT_TYPES as readonly string[]).includes(value);
}

// Safe for any input, including symbols and objects without a usable toString.
function describe(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return String(value);
  } catch {
    return typeof value;
  }
}

function lookup(state: OrderState, eventType: OrderEventType): OrderState | undefined {
  const row = TRANSITIONS[state];
  return Object.prototype.hasOwnProperty.call(row, eventType) ? row[eventType] : undefined;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  try {
    if (!isOrderState(state) || !isOrderEventType(eventType)) return false;
    return lookup(state, eventType) !== undefined;
  } catch {
    return false;
  }
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown =
    typeof event === 'object' && event !== null ? (event as { type?: unknown }).type : undefined;

  if (!isOrderState(state) || !isOrderEventType(eventType)) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }

  const next = lookup(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(state, eventType);
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!isOrderState(initial)) {
    throw new InvalidTransitionError(describe(initial), 'replay');
  }
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(initial, 'replay');
  }

  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
