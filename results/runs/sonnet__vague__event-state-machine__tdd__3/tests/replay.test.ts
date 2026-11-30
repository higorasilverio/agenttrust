import { describe, it, expect } from 'vitest';
import { replay, InvalidTransitionError } from '../src/index';

describe('replay', () => {
  it('returns the initial state for no events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('applies events and records history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('supports a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'paid')).toEqual({
      state: 'refunded',
      history: ['paid', 'refunded'],
    });
  });

  it('throws on the first invalid event', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('rejects an invalid initial state, even with no events', () => {
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
    expect(() => replay([], 'constructor' as any)).toThrow(InvalidTransitionError);
  });

  it('rejects untrusted event lists and items', () => {
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
    expect(() => replay('pay' as any)).toThrow(InvalidTransitionError);
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'bogus' } as any])).toThrow(InvalidTransitionError);
  });

  it('does not mutate the input', () => {
    const events = [{ type: 'pay' as const }];
    replay(events);
    expect(events).toEqual([{ type: 'pay' }]);
  });
});
