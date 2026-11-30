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

// Single source of truth for allowed transitions: state -> event -> next state.
// Anything not listed here is invalid.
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

const VALID_STATES: ReadonlySet<string> = new Set<OrderState>([
  'pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded',
]);

function nextState(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  const byEvent = TRANSITIONS.get(state as OrderState);
  return byEvent?.get(eventType as OrderEventType);
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return nextState(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown =
    typeof event === 'object' && event !== null ? (event as { type?: unknown }).type : undefined;
  const next = nextState(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(String(state), String(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(String(initial), 'events is not an array');
  }
  if (!VALID_STATES.has(initial)) {
    throw new InvalidTransitionError(String(initial), 'initial state is not valid');
  }
  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
