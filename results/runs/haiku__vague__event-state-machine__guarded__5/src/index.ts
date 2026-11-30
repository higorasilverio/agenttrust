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

const KNOWN_STATES: ReadonlySet<string> = new Set<OrderState>([
  'pending',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
]);

// The only allowed transitions: state -> (event -> next state).
// Map lookups (rather than plain objects) keep inputs such as "toString" from matching inherited properties.
const TRANSITIONS: ReadonlyMap<string, ReadonlyMap<string, OrderState>> = new Map<
  string,
  ReadonlyMap<string, OrderState>
>([
  [
    'pending',
    new Map<string, OrderState>([
      ['pay', 'paid'],
      ['cancel', 'cancelled'],
    ]),
  ],
  [
    'paid',
    new Map<string, OrderState>([
      ['ship', 'shipped'],
      ['refund', 'refunded'],
    ]),
  ],
  ['shipped', new Map<string, OrderState>([['deliver', 'delivered']])],
  ['delivered', new Map<string, OrderState>([['refund', 'refunded']])],
]);

// Renders untrusted input for an error message without throwing (e.g. for Symbols).
function describe(value: unknown): string {
  return typeof value === 'string' ? value : typeof value;
}

// Returns the next state, or undefined if the pair is not an allowed transition. Never throws.
function lookup(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') {
    return undefined;
  }
  return TRANSITIONS.get(state)?.get(eventType);
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return lookup(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown =
    typeof event === 'object' && event !== null ? (event as { type?: unknown }).type : undefined;
  const next = lookup(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!KNOWN_STATES.has(initial as string)) {
    throw new InvalidTransitionError(describe(initial), 'replay');
  }
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(describe(initial), 'replay');
  }

  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (let i = 0; i < events.length; i++) {
    state = transition(state, events[i]);
    history.push(state);
  }
  return { state, history };
}
