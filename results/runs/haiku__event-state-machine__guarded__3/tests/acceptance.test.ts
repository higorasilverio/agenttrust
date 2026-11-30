import { expect, test } from 'vitest';
import { InvalidTransitionError, replay, transition } from '../src/index';

test('acceptance: an order goes from pending to delivered', () => {
  expect(transition('pending', { type: 'pay' })).toBe('paid');
  expect(transition('paid', { type: 'ship' })).toBe('shipped');
  expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
});

test('acceptance: an unpaid order cannot be shipped', () => {
  expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
});

test('acceptance: replay returns the final state', () => {
  expect(replay([{ type: 'pay' }, { type: 'ship' }]).state).toBe('shipped');
});
