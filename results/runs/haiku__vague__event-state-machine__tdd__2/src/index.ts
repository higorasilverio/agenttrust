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

const TRANSITIONS: Readonly<Record<OrderState, Readonly<Partial<Record<OrderEventType, OrderState>>>>> = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
  cancelled: {},
  refunded: {},
};

function isOrderState(value: unknown): value is OrderState {
  return typeof value === 'string' && Object.hasOwn(TRANSITIONS, value);
}

// Returns the next state, or undefined when the pair is not allowed or the input is malformed.
function nextState(state: unknown, eventType: unknown): OrderState | undefined {
  if (!isOrderState(state) || typeof eventType !== 'string') return undefined;
  const table = TRANSITIONS[state];
  return Object.hasOwn(table, eventType) ? table[eventType as OrderEventType] : undefined;
}

function describeValue(value: unknown): string {
  return typeof value === 'string' ? value : `<${typeof value}>`;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return nextState(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType: unknown = typeof event === 'object' && event !== null ? event.type : undefined;
  const next = nextState(state, eventType);
  if (next === undefined) {
    throw new InvalidTransitionError(describeValue(state), describeValue(eventType));
  }
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!isOrderState(initial)) {
    throw new InvalidTransitionError(describeValue(initial), 'replay');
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
