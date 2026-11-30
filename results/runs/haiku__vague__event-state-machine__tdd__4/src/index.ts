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

const TRANSITIONS = new Map<string, OrderState>([
  ['pending|pay', 'paid'],
  ['paid|ship', 'shipped'],
  ['shipped|deliver', 'delivered'],
  ['pending|cancel', 'cancelled'],
  ['paid|refund', 'refunded'],
  ['delivered|refund', 'refunded'],
]);

function lookup(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') {
    return undefined;
  }
  return TRANSITIONS.get(`${state}|${eventType}`);
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return lookup(state, eventType) !== undefined;
}

// Describes untrusted input for error messages without calling String() on it,
// which can throw (e.g. objects with no prototype).
function describeValue(value: unknown): string {
  return typeof value === 'string' ? value : `<${typeof value}>`;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown =
    typeof event === 'object' && event !== null ? (event as { type?: unknown }).type : undefined;
  const next = lookup(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describeValue(state), describeValue(eventType));
  }
  return next;
}

const STATES = new Set<string>(['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded']);

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(describeValue(initial), 'replay');
  }
  if (typeof initial !== 'string' || !STATES.has(initial)) {
    throw new InvalidTransitionError(describeValue(initial), 'replay');
  }
  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
