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
  throw new Error('Not implemented');
}

export function transition(state: OrderState, event: OrderEvent): OrderState {
  throw new Error('Not implemented');
}

export function replay(events: readonly OrderEvent[], initial: OrderState = 'pending'): ReplayResult {
  throw new Error('Not implemented');
}
