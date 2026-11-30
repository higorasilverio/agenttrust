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

function next(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  if (!Object.hasOwn(TRANSITIONS, state)) return undefined;
  const row = TRANSITIONS[state as OrderState];
  if (!Object.hasOwn(row, eventType)) return undefined;
  return row[eventType as OrderEventType];
}

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return next(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const type: unknown = event !== null && typeof event === 'object' ? (event as { type?: unknown }).type : undefined;
  const result = next(state, type);
  if (result === undefined) throw new InvalidTransitionError(String(state), String(type));
  return result;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Object.hasOwn(TRANSITIONS, initial)) throw new InvalidTransitionError(String(initial), 'replay');
  if (!Array.isArray(events)) throw new InvalidTransitionError(String(initial), String(events));
  let state = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
