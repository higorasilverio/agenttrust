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

const TRANSITIONS: Readonly<Record<string, Readonly<Record<string, OrderState>>>> = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
  cancelled: {},
  refunded: {},
};

const has = (o: object, k: unknown): k is string =>
  typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

function next(state: unknown, eventType: unknown): OrderState | undefined {
  if (!has(TRANSITIONS, state)) return undefined;
  const row = TRANSITIONS[state];
  return has(row, eventType) ? row[eventType] : undefined;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return next(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const type: unknown =
    event !== null && typeof event === 'object' ? (event as { type?: unknown }).type : undefined;
  const result = next(state, type);
  if (result === undefined) throw new InvalidTransitionError(String(state), String(type));
  return result;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events) || !has(TRANSITIONS, initial)) {
    throw new InvalidTransitionError(String(initial), 'undefined');
  }
  let state = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
