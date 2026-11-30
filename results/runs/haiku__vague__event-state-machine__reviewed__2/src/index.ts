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

const STATES = new Set<string>(Object.keys(TRANSITIONS));
const EVENT_TYPES = new Set<string>(['pay', 'ship', 'deliver', 'cancel', 'refund']);

function isOrderState(value: unknown): value is OrderState {
  return typeof value === 'string' && STATES.has(value);
}

function isEventType(value: unknown): value is OrderEventType {
  return typeof value === 'string' && EVENT_TYPES.has(value);
}

function describe(value: unknown): string {
  try {
    return typeof value === 'string' ? value : String(value);
  } catch {
    return '<unprintable>';
  }
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  if (!isOrderState(state) || !isEventType(eventType)) {
    return false;
  }
  return Object.prototype.hasOwnProperty.call(TRANSITIONS[state], eventType);
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  let eventType: unknown;
  try {
    eventType = event !== null && typeof event === 'object' ? event.type : undefined;
  } catch {
    eventType = undefined;
  }

  if (!isOrderState(state)) {
    throw new InvalidTransitionError(describe(state), describe(eventType));
  }
  if (!canTransition(state, eventType as OrderEventType)) {
    throw new InvalidTransitionError(state, describe(eventType));
  }
  return TRANSITIONS[state][eventType as OrderEventType] as OrderState;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!isOrderState(initial)) {
    throw new InvalidTransitionError(describe(initial), 'replay');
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
