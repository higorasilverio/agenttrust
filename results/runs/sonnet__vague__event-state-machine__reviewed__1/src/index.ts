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

const TRANSITIONS: ReadonlyMap<string, ReadonlyMap<string, OrderState>> = new Map([
  ['pending', new Map<string, OrderState>([['pay', 'paid'], ['cancel', 'cancelled']])],
  ['paid', new Map<string, OrderState>([['ship', 'shipped'], ['refund', 'refunded']])],
  ['shipped', new Map<string, OrderState>([['deliver', 'delivered']])],
  ['delivered', new Map<string, OrderState>([['refund', 'refunded']])],
  ['cancelled', new Map<string, OrderState>()],
  ['refunded', new Map<string, OrderState>()],
]);

function describe(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

function next(state: unknown, eventType: unknown): OrderState | undefined {
  if (typeof state !== 'string' || typeof eventType !== 'string') return undefined;
  return TRANSITIONS.get(state)?.get(eventType);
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
    type = event === null || event === undefined ? undefined : (event as OrderEvent).type;
  } catch {
    type = undefined;
  }
  const result = next(state, type);
  if (result === undefined) throw new InvalidTransitionError(describe(state), describe(type));
  return result;
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  if (!Array.isArray(events)) throw new InvalidTransitionError(describe(initial), describe(events));
  if (!TRANSITIONS.has(initial as string)) throw new InvalidTransitionError(describe(initial), '(none)');
  let state = initial;
  const history: OrderState[] = [state];
  for (const event of events) {
    state = transition(state, event);
    history.push(state);
  }
  return { state, history };
}
