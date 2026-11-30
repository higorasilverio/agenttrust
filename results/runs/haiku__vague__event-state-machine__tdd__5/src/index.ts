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

const STATES: ReadonlySet<string> = new Set<string>([
  'pending',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
]);

// Allowed moves: state -> event type -> next state.
// Maps (not plain objects) so keys like "__proto__" or "constructor" are never matched.
const TRANSITIONS: ReadonlyMap<OrderState, ReadonlyMap<OrderEventType, OrderState>> = new Map<
  OrderState,
  ReadonlyMap<OrderEventType, OrderState>
>([
  ['pending', new Map<OrderEventType, OrderState>([['pay', 'paid'], ['cancel', 'cancelled']])],
  ['paid', new Map<OrderEventType, OrderState>([['ship', 'shipped'], ['refund', 'refunded']])],
  ['shipped', new Map<OrderEventType, OrderState>([['deliver', 'delivered']])],
  ['delivered', new Map<OrderEventType, OrderState>([['refund', 'refunded']])],
]);

// Input comes from an external queue, so every value is checked at runtime.
function nextState(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  return TRANSITIONS.get(state as OrderState)?.get(eventType as OrderEventType);
}

function isState(value: unknown): value is OrderState {
  return typeof value === 'string' && STATES.has(value);
}

// Label used in error messages for values that are not strings.
function label(value: unknown): string {
  return typeof value === 'string' ? value : `<${value === null ? 'null' : typeof value}>`;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return nextState(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown = typeof event === 'object' && event !== null ? event.type : undefined;
  const next = nextState(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(label(state), label(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!isState(initial)) {
    throw new InvalidTransitionError(label(initial), 'replay');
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
