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

// The only allowed transitions: state -> (event type -> next state).
// Anything not listed here is invalid.
const TRANSITIONS: ReadonlyMap<string, ReadonlyMap<string, OrderState>> = new Map<string, ReadonlyMap<string, OrderState>>([
  ['pending', new Map<string, OrderState>([['pay', 'paid'], ['cancel', 'cancelled']])],
  ['paid', new Map<string, OrderState>([['ship', 'shipped'], ['refund', 'refunded']])],
  ['shipped', new Map<string, OrderState>([['deliver', 'delivered']])],
  ['delivered', new Map<string, OrderState>([['refund', 'refunded']])],
]);

const ORDER_STATES: ReadonlySet<string> = new Set<string>([
  'pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded',
]);

// Map.get never throws, even for untrusted (non-string) keys.
function lookup(state: unknown, eventType: unknown): OrderState | undefined {
  const byEvent = TRANSITIONS.get(state as string);
  return byEvent?.get(eventType as string);
}

// Turns untrusted values into a printable string without ever throwing.
function describe(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return `<${typeof value}>`;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return lookup(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown = typeof event === 'object' && event !== null ? event.type : undefined;
  const next = lookup(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(describe(initial), `<events is ${typeof events}>`);
  }
  if (!ORDER_STATES.has(initial as string)) {
    throw new InvalidTransitionError(describe(initial), '<invalid initial state>');
  }

  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
