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

const ORDER_STATES: ReadonlySet<string> = new Set<OrderState>([
  'pending',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
]);

// Single source of truth for allowed transitions. Map (not a plain object)
// so that keys such as "__proto__" or "constructor" can never match.
const TRANSITIONS: ReadonlyMap<OrderState, ReadonlyMap<OrderEventType, OrderState>> = new Map<
  OrderState,
  ReadonlyMap<OrderEventType, OrderState>
>([
  ['pending', new Map<OrderEventType, OrderState>([['pay', 'paid'], ['cancel', 'cancelled']])],
  ['paid', new Map<OrderEventType, OrderState>([['ship', 'shipped'], ['refund', 'refunded']])],
  ['shipped', new Map<OrderEventType, OrderState>([['deliver', 'delivered']])],
  ['delivered', new Map<OrderEventType, OrderState>([['refund', 'refunded']])],
]);

function lookup(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  return TRANSITIONS.get(state as OrderState)?.get(eventType as OrderEventType);
}

function describe(value: unknown): string {
  if (value === null) return 'null';
  return typeof value === 'string' ? value : typeof value;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return lookup(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType =
    typeof event === 'object' && event !== null
      ? (event as { type?: unknown }).type
      : undefined;
  const next = lookup(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!ORDER_STATES.has(initial as string)) {
    throw new InvalidTransitionError(describe(initial), 'replay');
  }
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(describe(initial), 'replay');
  }
  let state = initial;
  const history: OrderState[] = [initial];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
