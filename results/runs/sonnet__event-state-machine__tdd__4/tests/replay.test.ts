import { describe, it, expect } from 'vitest';
import { replay, InvalidTransitionError, type OrderEvent } from '../src/index';

describe('replay', () => {
  it('empty events returns initial state and history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('applies events in order from default pending', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('uses a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });

  it('throws on the first invalid event', () => {
    try {
      replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' as any }]);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });

  it('throws for an invalid initial state', () => {
    expect(() => replay([{ type: 'pay' }], 'bogus' as any)).toThrow(InvalidTransitionError);
  });

  it('does not mutate its input', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    const frozen = Object.freeze(events.map((e) => Object.freeze(e)));
    replay(frozen);
    expect(events).toEqual(snapshot);
  });

  it('returns a fresh history each call', () => {
    const a = replay([]);
    a.history.push('paid');
    expect(replay([]).history).toEqual(['pending']);
  });
});
