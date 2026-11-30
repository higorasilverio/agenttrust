import { describe, it, expect } from 'vitest';
import { replay, InvalidTransitionError } from '../src/index';

describe('replay', () => {
  it('returns pending with one-entry history for no events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('applies the full flow', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    });
  });

  it('honours a custom initial state', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
  });

  it('throws on the first invalid event', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'cancel' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });

  it('throws on malformed events or input', () => {
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'nope' as any }])).toThrow(InvalidTransitionError);
    expect(() => replay(undefined as any)).toThrow(InvalidTransitionError);
    expect(() => replay('pay' as any)).toThrow(InvalidTransitionError);
  });

  it('throws on an unknown initial state', () => {
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
    expect(() => replay([], 'constructor' as any)).toThrow(InvalidTransitionError);
  });

  it('accepts terminal initial states with no events', () => {
    expect(replay([], 'cancelled')).toEqual({ state: 'cancelled', history: ['cancelled'] });
  });

  it('does not mutate the input events', () => {
    const events = [{ type: 'pay' as const }];
    replay(events);
    expect(events).toEqual([{ type: 'pay' }]);
  });
});
