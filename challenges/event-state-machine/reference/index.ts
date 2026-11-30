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

// Maps, not plain objects: a plain object would "find" inherited keys such as "toString".
const TRANSITIONS = new Map<string, Map<string, OrderState>>([
  ['pending', new Map<string, OrderState>([['pay', 'paid'], ['cancel', 'cancelled']])],
  ['paid', new Map<string, OrderState>([['ship', 'shipped'], ['refund', 'refunded']])],
  ['shipped', new Map<string, OrderState>([['deliver', 'delivered']])],
  ['delivered', new Map<string, OrderState>([['refund', 'refunded']])],
]);

const next = (state: string, eventType: string) => TRANSITIONS.get(state)?.get(eventType);

export function canTransition(state: OrderState, eventType: OrderEventType): boolean {
  return next(state, eventType) !== undefined;
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  const eventType = (event as { type?: unknown } | null)?.type;
  const result = typeof eventType === 'string' ? next(state, eventType) : undefined;
  if (result === undefined) throw new InvalidTransitionError(String(state), String(eventType));
  return result;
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
