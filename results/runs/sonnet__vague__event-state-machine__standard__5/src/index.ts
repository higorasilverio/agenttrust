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

const TABLE: Readonly<Record<OrderState, Readonly<Partial<Record<OrderEventType, OrderState>>>>> = {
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
  if (!has(TABLE, state)) return undefined;
  const row = TABLE[state as OrderState];
  return has(row, eventType) ? row[eventType as OrderEventType] : undefined;
}

function str(v: unknown): string {
  try {
    return typeof v === 'string' ? v : String(v);
  } catch {
    return typeof v;
  }
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  try {
    return next(state, eventType) !== undefined;
  } catch {
    return false;
  }
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  let type: unknown;
  try {
    type = event !== null && typeof event === 'object' ? (event as OrderEvent).type : undefined;
  } catch {
    type = undefined;
  }
  const to = next(state, type);
  if (to === undefined) throw new InvalidTransitionError(str(state), str(type));
  return to;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events) || !has(TABLE, initial)) {
    throw new InvalidTransitionError(str(initial), 'undefined');
  }
  let state = initial;
  const history: OrderState[] = [state];
  for (const e of events) {
    state = transition(state, e);
    history.push(state);
  }
  return { state, history };
}
