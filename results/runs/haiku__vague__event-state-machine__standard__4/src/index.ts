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

const TRANSITIONS: Readonly<Record<OrderEventType, Readonly<Partial<Record<OrderState, OrderState>>>>> = {
  pay: { pending: 'paid' },
  ship: { paid: 'shipped' },
  deliver: { shipped: 'delivered' },
  cancel: { pending: 'cancelled' },
  refund: { paid: 'refunded', delivered: 'refunded' },
};

const STATES: ReadonlySet<string> = new Set<OrderState>([
  'pending',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
]);

const EVENT_TYPES: ReadonlySet<string> = new Set<OrderEventType>(['pay', 'ship', 'deliver', 'cancel', 'refund']);

function isOrderState(value: unknown): value is OrderState {
  return typeof value === 'string' && STATES.has(value);
}

function isOrderEventType(value: unknown): value is OrderEventType {
  return typeof value === 'string' && EVENT_TYPES.has(value);
}

// Safe description for error messages; never throws, even for hostile values.
function describe(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return String(value);
  } catch {
    return '<unprintable>';
  }
}

function nextState(state: unknown, eventType: unknown): OrderState | undefined {
  if (!isOrderState(state) || !isOrderEventType(eventType)) return undefined;
  return Object.prototype.hasOwnProperty.call(TRANSITIONS[eventType], state)
    ? TRANSITIONS[eventType][state]
    : undefined;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return nextState(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown =
    typeof event === 'object' && event !== null ? (event as { type?: unknown }).type : undefined;
  const next = nextState(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!isOrderState(initial)) {
    throw new InvalidTransitionError(describe(initial), 'replay');
  }
  if (!Array.isArray(events)) {
    throw new InvalidTransitionError(describe(initial), 'replay');
  }
  let state: OrderState = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
