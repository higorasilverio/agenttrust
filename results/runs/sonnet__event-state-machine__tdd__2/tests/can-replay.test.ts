import { describe, it, expect } from 'vitest';
import { canTransition, replay, InvalidTransitionError, type OrderEvent } from '../src/index';

describe('canTransition', () => {
  it('true for table entries', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
    expect(canTransition('pending', 'cancel')).toBe(true);
    expect(canTransition('paid', 'ship')).toBe(true);
    expect(canTransition('paid', 'refund')).toBe(true);
    expect(canTransition('shipped', 'deliver')).toBe(true);
    expect(canTransition('delivered', 'refund')).toBe(true);
  });

  it('false for others', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
    expect(canTransition('cancelled', 'pay')).toBe(false);
    expect(canTransition('refunded', 'refund')).toBe(false);
  });

  it('never throws on garbage', () => {
    for (const bad of ['constructor', '__proto__', 'toString', '', 'x']) {
      expect(canTransition(bad as never, 'pay')).toBe(false);
      expect(canTransition('pending', bad as never)).toBe(false);
    }
    expect(canTransition(undefined as never, null as never)).toBe(false);
    expect(canTransition({} as never, 5 as never)).toBe(false);
  });
});

describe('replay', () => {
  it('defaults to pending and records history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('honours initial state', () => {
    expect(replay([{ type: 'deliver' }], 'shipped')).toEqual({
      state: 'delivered',
      history: ['shipped', 'delivered'],
    });
  });

  it('throws on first invalid event', () => {
    const run = () => replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' as never }]);
    expect(run).toThrow(InvalidTransitionError);
    try {
      run();
    } catch (e) {
      expect((e as InvalidTransitionError).state).toBe('paid');
      expect((e as InvalidTransitionError).eventType).toBe('cancel');
    }
  });

  it('does not mutate input', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    Object.freeze(events);
    replay(events);
    expect(events).toEqual(snapshot);
  });

  it('returns a fresh history each call', () => {
    const a = replay([{ type: 'pay' }]);
    const b = replay([{ type: 'pay' }]);
    expect(a.history).not.toBe(b.history);
  });
});
