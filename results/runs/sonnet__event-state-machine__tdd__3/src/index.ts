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

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return has(TRANSITIONS, state) && has(TRANSITIONS[state], eventType);
}

const TRANSITIONS: Record<string, Record<string, OrderState>> = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
};

const has = (o: object, k: unknown): k is string =>
  typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const type = event?.type;
  if (has(TRANSITIONS, state) && has(TRANSITIONS[state], type)) {
    return TRANSITIONS[state][type];
  }
  throw new InvalidTransitionError(String(state), String(type));
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  let state = initial;
  const history: OrderState[] = [initial];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
