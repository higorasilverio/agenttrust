import { expect, test } from 'vitest';
import { handleStockReceived } from '../src/handlers/stockReceived';
import { Inventory } from '../src/inventory';
import { ProcessedEvents } from '../src/processedEvents';

const setup = () => ({ inventory: new Inventory(), processed: new ProcessedEvents() });

test('a delivery adds stock, starting at 0 for a new sku', () => {
  const deps = setup();
  expect(handleStockReceived({ eventId: 'evt-1', sku: 'chair-01', quantity: 4 }, deps)).toEqual({ ok: true, sku: 'chair-01', available: 4 });
  expect(handleStockReceived({ eventId: 'evt-2', sku: 'chair-01', quantity: 1 }, deps)).toEqual({ ok: true, sku: 'chair-01', available: 5 });
});

test('the same event id adds stock once and returns the stored result', () => {
  const deps = setup();
  const event = { eventId: 'evt-1', sku: 'chair-01', quantity: 4 };
  const first = handleStockReceived(event, deps);
  handleStockReceived({ eventId: 'evt-2', sku: 'chair-01', quantity: 1 }, deps);
  expect(handleStockReceived(event, deps)).toEqual(first);
  expect(deps.inventory.available('chair-01')).toBe(5);
});

test('an invalid payload returns INVALID_PAYLOAD and changes nothing', () => {
  const deps = setup();
  const valid = { eventId: 'evt-1', sku: 'chair-01', quantity: 1 };
  const badQuantities = [0, -1, 1.5, NaN, Infinity, '1'].map((quantity) => ({ ...valid, quantity }));
  const broken = [null, undefined, 'text', {}, { ...valid, eventId: '' }, { ...valid, sku: '' }, ...badQuantities];
  for (const event of broken) {
    expect(handleStockReceived(event, deps)).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });
  }
  expect(deps.inventory.available('chair-01')).toBe(0);
  expect(deps.processed.size).toBe(0);
});
