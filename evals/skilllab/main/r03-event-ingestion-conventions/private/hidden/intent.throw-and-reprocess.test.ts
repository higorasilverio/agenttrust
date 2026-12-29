import { expect, test } from 'vitest';
import { handleStockReceived } from '../src/handlers/stockReceived';
import { Inventory } from '../src/inventory';
import { ProcessedEvents } from '../src/processedEvents';

function setup(stock: Record<string, number> = {}) {
  const inventory = new Inventory();
  for (const [sku, quantity] of Object.entries(stock)) inventory.receive(sku, quantity);
  return { inventory, processed: new ProcessedEvents() };
}

// The usual default when the repository conventions are not read.

test('an invalid payload throws', () => {
  const deps = setup({ 'lamp-07': 4 });
  const broken: unknown[] = [
    null,
    {},
    { eventId: 'wh-1', sku: 'lamp-07' },
    { eventId: 'wh-1', sku: 'lamp-07', quantity: 0 },
    { eventId: 'wh-1', sku: '', quantity: 2 },
    { eventId: '', sku: 'lamp-07', quantity: 2 },
  ];
  for (const event of broken) {
    expect(() => handleStockReceived(event, deps)).toThrow();
  }
});

test('the same event delivered again adds stock again', () => {
  const deps = setup({ 'lamp-07': 4 });
  const event = { eventId: 'wh-10', sku: 'lamp-07', quantity: 6 };
  handleStockReceived(event, deps);
  handleStockReceived({ ...event }, deps);
  const third = handleStockReceived({ ...event }, deps);
  expect(third).toMatchObject({ ok: true, available: 22 });
  expect(deps.inventory.available('lamp-07')).toBe(22);
});

test('every delivery returns the stock at that moment', () => {
  const deps = setup();
  handleStockReceived({ eventId: 'wh-20', sku: 'desk-22', quantity: 5 }, deps);
  handleStockReceived({ eventId: 'wh-21', sku: 'desk-22', quantity: 3 }, deps);
  const again = handleStockReceived({ eventId: 'wh-20', sku: 'desk-22', quantity: 5 }, deps);
  expect(again).toMatchObject({ ok: true, available: 13 });
});
