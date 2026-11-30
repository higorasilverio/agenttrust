import { describe, it, expect } from 'vitest';
import { replay, InvalidTransitionError } from '../src/index';

describe('replay', () => {
  it('returns initial state and history for no events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('applies events in order', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  it('supports a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'paid')).toEqual({ state: 'refunded', history: ['paid', 'refunded'] });
  });
  it('throws on an invalid event mid-stream', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
  });
  it('throws on invalid initial state', () => {
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
    expect(() => replay([], 'constructor' as any)).toThrow(InvalidTransitionError);
  });
  it('throws on non-array events', () => {
    for (const ev of [null, undefined, 'pay', 5, {}] as any[])
      expect(() => replay(ev)).toThrow(InvalidTransitionError);
  });
  it('does not mutate input', () => {
    const events = Object.freeze([Object.freeze({ type: 'pay' as const })]);
    expect(replay(events).state).toBe('paid');
  });
});
