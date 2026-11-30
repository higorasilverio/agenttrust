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

const ALL_STATES: readonly OrderState[] = [
  'pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded',
];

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

function lookup(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  return TRANSITIONS.get(state)?.get(eventType);
}

// Best-effort description for error messages; never throws.
function describe(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || value == null) return String(value);
  return typeof value;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return lookup(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  let eventType: unknown;
  try {
    eventType = typeof event === 'object' && event !== null ? (event as { type?: unknown }).type : undefined;
  } catch {
    // A hostile getter on the event must not leak its raw error.
    eventType = undefined;
  }
  const next = lookup(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(describe(initial), 'replay: events is not an array');
  }
  if (!ALL_STATES.includes(initial)) {
    throw new InvalidTransitionError(describe(initial), 'replay: unknown initial state');
  }
  let state = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
