import { describe, it, expect } from 'vitest';
import { replay, transition, InvalidTransitionError } from '../src/index';

describe('replay', () => {
  it('returns pending with single-entry history for no events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('replays the happy path', () => {
    const r = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(r).toEqual({ state: 'delivered', history: ['pending', 'paid', 'shipped', 'delivered'] });
  });

  it('honours a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });

  it('throws on an invalid event in the middle', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'cancel' }])).toThrow(InvalidTransitionError);
  });

  it('throws on invalid initial state, even with no events', () => {
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }], 'bogus' as any)).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when events is not an array', () => {
    for (const bad of [null, undefined, 'pay', 42, {}]) {
      expect(() => replay(bad as any)).toThrow(InvalidTransitionError);
    }
  });

  it('throws InvalidTransitionError for items without a usable type', () => {
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: Object.create(null) } as any])).toThrow(InvalidTransitionError);
    expect(() => transition(Object.create(null), { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('does not mutate its input', () => {
    const events = [{ type: 'pay' as const }];
    replay(events);
    expect(events).toEqual([{ type: 'pay' }]);
  });
});
