import { describe, it, expect } from 'vitest';
import { replay, transition, InvalidTransitionError } from '../src/index';

describe('replay', () => {
  it('returns the initial state and history for no events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('applies events from pending by default', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('supports a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });

  it('throws InvalidTransitionError at the first invalid event', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'cancel' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('rejects an invalid initial state, even with no events', () => {
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
  });

  it('rejects untrusted input', () => {
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
    expect(() => replay('pay' as any)).toThrow(InvalidTransitionError);
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'bogus' } as any])).toThrow(InvalidTransitionError);
  });

  it('does not mutate its input', () => {
    const events = [{ type: 'pay' }, { type: 'ship' }] as const;
    replay(events);
    expect(events).toHaveLength(2);
  });
});

describe('transition error formatting', () => {
  it('does not crash on exotic values', () => {
    const exotic: any = { type: Object.create(null) };
    expect(() => transition('pending', exotic)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: Symbol('x') } as any)).toThrow(InvalidTransitionError);
  });
});
