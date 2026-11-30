import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

describe('validation', () => {
  it('rejects bad limit', () => {
    for (const limit of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
    }
  });
  it('rejects bad windowMs', () => {
    for (const windowMs of [0, -5, NaN, Infinity]) {
      expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
    }
  });
});
