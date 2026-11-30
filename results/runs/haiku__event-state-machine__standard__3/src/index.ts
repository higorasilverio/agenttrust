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

// Single source of truth: state -> event type -> next state.
// A Map is used so lookups never hit Object.prototype keys (e.g. "constructor").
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

// Converts any runtime value to a string for the error message without throwing.
function describe(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'symbol') return value.toString();
  try {
    return String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  try {
    return lookup(state, eventType) !== undefined;
  } catch {
    return false;
  }
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  // Event data is untrusted: it may be null, not an object, or lack a type.
  const eventType: unknown = (event as unknown as { type?: unknown } | null | undefined)?.type;
  const next = lookup(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  let state: OrderState = initial;
  const history: OrderState[] = [initial];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
