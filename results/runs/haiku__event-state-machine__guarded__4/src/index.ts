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

// The single source of truth for valid transitions (see SPEC.md).
// Maps are used instead of plain objects so that inputs such as "constructor"
// or "__proto__" never match inherited properties.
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
  if (typeof state !== 'string' || typeof eventType !== 'string') {
    return undefined;
  }
  return TRANSITIONS.get(state)?.get(eventType);
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return lookup(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  // Event data is external and may be malformed, so read `type` defensively.
  const eventType: unknown = (event as OrderEvent | null | undefined)?.type;
  const next = lookup(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(String(state), String(eventType));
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
