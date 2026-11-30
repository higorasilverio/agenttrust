import { describe, it, expect } from 'vitest';
import { replay, InvalidTransitionError, OrderEvent } from '../src/index';

describe('replay', () => {
  it('defaults to pending with no events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('applies events in order and records history', () => {
    const r = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(r.state).toBe('delivered');
    expect(r.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
  });

  it('honours a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });

  it('throws on the first invalid event', () => {
    try {
      replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' as any }]);
      expect.unreachable();
    } catch (err: any) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect(err.state).toBe('paid');
      expect(err.eventType).toBe('cancel');
    }
  });

  it('throws for an invalid initial state', () => {
    expect(() => replay([{ type: 'pay' }], 'constructor' as any)).toThrow(InvalidTransitionError);
  });

  it('does not mutate its input', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const copy = JSON.parse(JSON.stringify(events));
    const frozen = Object.freeze(events.map((e) => Object.freeze(e)));
    replay(frozen);
    expect(events).toEqual(copy);
  });

  it('returns a fresh history each call', () => {
    const a = replay([{ type: 'pay' }]);
    const b = replay([{ type: 'pay' }]);
    expect(a.history).not.toBe(b.history);
  });
});
