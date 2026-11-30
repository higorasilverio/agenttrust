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

const TABLE: Record<string, Record<string, OrderState>> = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
};

const has = (o: object, k: unknown): k is string =>
  typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

function next(state: unknown, eventType: unknown): OrderState | undefined {
  if (!has(TABLE, state)) return undefined;
  const row = TABLE[state];
  return has(row, eventType) ? row[eventType] : undefined;
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return next(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const type = typeof event === 'object' && event !== null ? (event as { type?: unknown }).type : undefined;
  const result = next(state, type);
  if (result === undefined) throw new InvalidTransitionError(String(state), String(type));
  return result;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  const STATES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
  if (!STATES.includes(initial as string)) throw new InvalidTransitionError(String(initial), 'replay');
  if (!Array.isArray(events)) throw new InvalidTransitionError(initial, 'replay');
  let state = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
