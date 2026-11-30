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

// Allowed transitions: state -> (event type -> next state).
// Maps are used instead of plain objects so that untrusted input such as
// "toString" or "__proto__" can never match an inherited property.
const TRANSITIONS: ReadonlyMap<OrderState, ReadonlyMap<OrderEventType, OrderState>> = new Map([
  ['pending', new Map<OrderEventType, OrderState>([
    ['pay', 'paid'],
    ['cancel', 'cancelled'],
  ])],
  ['paid', new Map<OrderEventType, OrderState>([
    ['ship', 'shipped'],
    ['refund', 'refunded'],
  ])],
  ['shipped', new Map<OrderEventType, OrderState>([
    ['deliver', 'delivered'],
  ])],
  ['delivered', new Map<OrderEventType, OrderState>([
    ['refund', 'refunded'],
  ])],
]);

const ORDER_STATES: ReadonlySet<string> = new Set<OrderState>([
  'pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded',
]);

const EVENT_TYPES: ReadonlySet<string> = new Set<OrderEventType>([
  'pay', 'ship', 'deliver', 'cancel', 'refund',
]);

function isOrderState(value: unknown): value is OrderState {
  return typeof value === 'string' && ORDER_STATES.has(value);
}

function isOrderEventType(value: unknown): value is OrderEventType {
  return typeof value === 'string' && EVENT_TYPES.has(value);
}

function nextState(state: unknown, eventType: unknown): OrderState | undefined {
  if (!isOrderState(state) || !isOrderEventType(eventType)) {
    return undefined;
  }
  return TRANSITIONS.get(state)?.get(eventType);
}

/** Returns true if the event type is allowed from the given state. Never throws. */
export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return nextState(state, eventType) !== undefined;
}

/**
 * Applies one event to a state and returns the new state.
 * Throws InvalidTransitionError for any invalid state, event shape, or disallowed transition.
 */
export function transition(state: OrderState, event: OrderEvent): OrderState {
  let eventType: unknown;
  try {
    // Reading properties of untrusted input may itself throw (e.g. a throwing getter).
    eventType = typeof event === 'object' && event !== null ? event.type : undefined;
  } catch {
    eventType = undefined;
  }

  const next = nextState(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }
  return next;
}

/**
 * Applies a list of events starting from `initial` (default 'pending').
 * `history` contains the initial state followed by every state reached.
 * Throws InvalidTransitionError if the initial state, the event list, or any event is invalid.
 */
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

// Converts arbitrary untrusted values to a short string for error messages without throwing.
function describe(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}
