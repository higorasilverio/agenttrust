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
// Nested Maps (instead of plain objects) so keys such as "constructor" or
// "__proto__" from untrusted input can never match an entry.
const TRANSITIONS: ReadonlyMap<string, ReadonlyMap<string, OrderState>> = new Map([
  ['pending', new Map<string, OrderState>([
    ['pay', 'paid'],
    ['cancel', 'cancelled'],
  ])],
  ['paid', new Map<string, OrderState>([
    ['ship', 'shipped'],
    ['refund', 'refunded'],
  ])],
  ['shipped', new Map<string, OrderState>([
    ['deliver', 'delivered'],
  ])],
  ['delivered', new Map<string, OrderState>([
    ['refund', 'refunded'],
  ])],
]);

const KNOWN_STATES: ReadonlySet<string> = new Set<OrderState>([
  'pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded',
]);

// Returns the next state, or undefined if the pair is not allowed.
// Never throws: non-string input simply has no entry.
function lookup(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  return TRANSITIONS.get(state)?.get(eventType);
}

// Human-readable label for error messages; safe for any input.
function label(value: unknown): string {
  return typeof value === 'string' ? value : `<${typeof value}>`;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return lookup(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown =
    typeof event === 'object' && event !== null ? (event as { type?: unknown }).type : undefined;
  const next = lookup(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(label(state), label(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(label(initial), '<events is not an array>');
  }
  if (!KNOWN_STATES.has(initial as string)) {
    throw new InvalidTransitionError(label(initial), 'replay');
  }
  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
