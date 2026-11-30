import { describe, expect, test } from 'vitest';
import { InvalidTransitionError, replay, type OrderEvent } from '../src/index';

describe('SPEC: replay', () => {
  test('starts from pending by default and returns final state and history', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }];
    expect(replay(events)).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  test('history starts with the initial state', () => {
    expect(replay([{ type: 'pay' }]).history[0]).toBe('pending');
  });

  test('empty event list returns the initial state with a one-item history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  test('accepts a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'paid')).toEqual({
      state: 'refunded',
      history: ['paid', 'refunded'],
    });
  });

  test('a custom initial state with no events returns that state', () => {
    expect(replay([], 'shipped')).toEqual({ state: 'shipped', history: ['shipped'] });
  });

  test('an invalid event in the middle throws InvalidTransitionError', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'deliver' }, { type: 'ship' }];
    expect(() => replay(events)).toThrow(InvalidTransitionError);
  });

  test('an unknown event type in the list throws InvalidTransitionError', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'hack' } as any])).toThrow(InvalidTransitionError);
  });

  test('a null entry in the list throws InvalidTransitionError', () => {
    expect(() => replay([{ type: 'pay' }, null as any])).toThrow(InvalidTransitionError);
  });

  test('an unknown initial state throws InvalidTransitionError', () => {
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
  });

  test('a non-array events value throws InvalidTransitionError', () => {
    expect(() => replay('pay' as any)).toThrow(InvalidTransitionError);
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
    expect(() => replay({ type: 'pay' } as any)).toThrow(InvalidTransitionError);
  });

  test('does not mutate the input list', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.stringify(events);
    replay(events);
    expect(JSON.stringify(events)).toBe(snapshot);
    expect(events).toHaveLength(2);
  });
});
