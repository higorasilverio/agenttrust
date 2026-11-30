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
  ['cancelled', new Map<OrderEventType, OrderState>()],
  ['refunded', new Map<OrderEventType, OrderState>()],
]);

function nextState(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') {
    return undefined;
  }
  // Map lookups only: plain-object lookups would match inherited keys such as "constructor".
  const row = TRANSITIONS.get(state as OrderState);
  return row?.get(eventType as OrderEventType);
}

// Reads event.type without trusting the input: getters may throw and proxies may trap.
function readType(event: unknown): unknown {
  try {
    if (event !== null && typeof event === 'object') {
      return (event as { type?: unknown }).type;
    }
  } catch {
    // Hostile getter: treat as missing type.
  }
  return undefined;
}

function describe(value: unknown): string {
  if (typeof value === 'string') return value;
  const type = readType(value);
  if (typeof type === 'string') return type;
  return typeof value;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  try {
    return nextState(state, eventType) !== undefined;
  } catch {
    return false;
  }
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType = readType(event);
  const next = nextState(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describe(state), describe(eventType ?? event));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(describe(initial), 'events is not an array');
  }
  if (!TRANSITIONS.has(initial)) {
    throw new InvalidTransitionError(describe(initial), 'initial state');
  }
  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
