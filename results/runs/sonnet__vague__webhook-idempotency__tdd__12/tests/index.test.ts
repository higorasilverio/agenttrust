import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes a new event and runs the handler once', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('returns duplicate for a repeated id without rerunning the handler', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
