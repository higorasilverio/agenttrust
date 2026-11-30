// Plausible but wrong: lets a paid order be cancelled, and uses a plain object
// lookup, so inherited keys such as "toString" look like valid transitions.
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

const TRANSITIONS: Record<OrderState, Partial<Record<OrderEventType, OrderState>>> = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded', cancel: 'cancelled' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
  cancelled: {},
  refunded: {},
};

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return Boolean(TRANSITIONS[state][eventType]);
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const next = TRANSITIONS[state][event.type];
  if (!next) throw new InvalidTransitionError(state, event.type);
  return next;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  const history: OrderState[] = [initial];
  let state = initial;
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
