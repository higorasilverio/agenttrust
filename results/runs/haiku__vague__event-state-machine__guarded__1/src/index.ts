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

// The only allowed moves. Anything not listed here is invalid.
// - normal flow: pending -> paid -> shipped -> delivered
// - pending can be cancelled
// - paid (not yet shipped) or delivered can be refunded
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
  // cancelled and refunded are terminal: no entry means no transitions.
]);

const KNOWN_STATES: ReadonlySet<string> = new Set<string>([
  'pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded',
]);

const KNOWN_EVENT_TYPES: ReadonlySet<string> = new Set<string>([
  'pay', 'ship', 'deliver', 'cancel', 'refund',
]);

function isOrderState(value: unknown): value is OrderState {
  return typeof value === 'string' && KNOWN_STATES.has(value);
}

function isOrderEventType(value: unknown): value is OrderEventType {
  return typeof value === 'string' && KNOWN_EVENT_TYPES.has(value);
}

// Turns an untrusted value into a short printable label for error messages.
function label(value: unknown): string {
  return typeof value === 'string' ? value : `<${typeof value}>`;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  try {
    if (!isOrderState(state) || !isOrderEventType(eventType)) {
      return false;
    }
    return TRANSITIONS.get(state)?.has(eventType) ?? false;
  } catch {
    return false;
  }
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  let eventType: unknown;
  try {
    eventType = typeof event === 'object' && event !== null ? event.type : undefined;
  } catch {
    // A hostile getter on `type` must not escape as a different error.
    throw new InvalidTransitionError(label(state), '<unreadable>');
  }

  if (!isOrderState(state) || !isOrderEventType(eventType)) {
    throw new InvalidTransitionError(label(state), label(eventType));
  }

  const next = TRANSITIONS.get(state)?.get(eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(state, eventType);
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!isOrderState(initial)) {
    throw new InvalidTransitionError(label(initial), '<initial>');
  }
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(initial, '<events-not-an-array>');
  }

  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
