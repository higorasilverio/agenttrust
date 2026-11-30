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

// Single source of truth for allowed events. Maps are used (not object literals)
// so that untrusted keys such as "constructor" or "__proto__" never match.
const TRANSITIONS: ReadonlyMap<OrderState, ReadonlyMap<OrderEventType, OrderState>> = new Map([
  ['pending', new Map<OrderEventType, OrderState>([['pay', 'paid'], ['cancel', 'cancelled']])],
  ['paid', new Map<OrderEventType, OrderState>([['ship', 'shipped'], ['refund', 'refunded']])],
  ['shipped', new Map<OrderEventType, OrderState>([['deliver', 'delivered']])],
  ['delivered', new Map<OrderEventType, OrderState>([['refund', 'refunded']])],
  ['cancelled', new Map<OrderEventType, OrderState>()],
  ['refunded', new Map<OrderEventType, OrderState>()],
]);

const ALL_STATES: ReadonlySet<string> = new Set(TRANSITIONS.keys());

/** Returns the next state, or undefined if the input is unknown or the move is not allowed. Never throws. */
function nextState(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  return TRANSITIONS.get(state as OrderState)?.get(eventType as OrderEventType);
}

/** Describes an untrusted value for error messages without calling into it. */
function describe(value: unknown): string {
  return typeof value === 'string' ? value : `<${typeof value}>`;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return nextState(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  if (typeof event !== 'object' || event === null) {
    throw new InvalidTransitionError(describe(state), `<invalid event: ${typeof event}>`);
  }
  // Reading `type` may run untrusted code (e.g. a throwing getter); treat that as invalid input.
  let eventType: unknown;
  try {
    eventType = event.type;
  } catch {
    throw new InvalidTransitionError(describe(state), '<unreadable event type>');
  }
  const next = nextState(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (typeof initial !== 'string' || !ALL_STATES.has(initial)) {
    throw new InvalidTransitionError(describe(initial), 'replay');
  }
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(initial, '<events is not an array>');
  }
  let state: OrderState = initial;
  const history: OrderState[] = [initial];
  for (let i = 0; i < events.length; i++) {
    state = transition(state, events[i]);
    history.push(state);
  }
  return { state, history };
}
