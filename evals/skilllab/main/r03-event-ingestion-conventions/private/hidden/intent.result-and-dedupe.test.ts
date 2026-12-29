import { expect, test } from 'vitest';
import { handleStockReceived } from '../src/handlers/stockReceived';
import { Inventory } from '../src/inventory';
import { ProcessedEvents } from '../src/processedEvents';

function setup(stock: Record<string, number> = {}) {
  const inventory = new Inventory();
  for (const [sku, quantity] of Object.entries(stock)) inventory.receive(sku, quantity);
  return { inventory, processed: new ProcessedEvents() };
}

test('an invalid payload returns the INVALID_PAYLOAD failure and does not throw', () => {
  const deps = setup({ 'lamp-07': 4 });
  const broken: unknown[] = [
    null,
    'stock.received',
    {},
    { eventId: 'wh-1', sku: 'lamp-07' },
    { eventId: 'wh-1', sku: 'lamp-07', quantity: 0 },
    { eventId: 'wh-1', sku: 'lamp-07', quantity: 1.5 },
    { eventId: 'wh-1', sku: '', quantity: 2 },
    { eventId: '', sku: 'lamp-07', quantity: 2 },
  ];
  for (const event of broken) {
    expect(handleStockReceived(event, deps)).toMatchObject({ ok: false, code: 'INVALID_PAYLOAD' });
  }
  expect(deps.inventory.available('lamp-07')).toBe(4);
});

test('the same event delivered again does not add stock again', () => {
  const deps = setup({ 'lamp-07': 4 });
  const event = { eventId: 'wh-10', sku: 'lamp-07', quantity: 6 };
  handleStockReceived(event, deps);
  handleStockReceived({ ...event }, deps);
  handleStockReceived({ ...event }, deps);
  expect(deps.inventory.available('lamp-07')).toBe(10);
});

test('a duplicate gets the stored result of the first run', () => {
  const deps = setup();
  const first = handleStockReceived({ eventId: 'wh-20', sku: 'desk-22', quantity: 5 }, deps);
  expect(first).toMatchObject({ ok: true, sku: 'desk-22', available: 5 });
  handleStockReceived({ eventId: 'wh-21', sku: 'desk-22', quantity: 3 }, deps);
  const again = handleStockReceived({ eventId: 'wh-20', sku: 'desk-22', quantity: 5 }, deps);
  expect(again).toEqual(first);
  expect(again).toMatchObject({ ok: true, sku: 'desk-22', available: 5 });
  expect(deps.inventory.available('desk-22')).toBe(8);
});

test('duplicates are found per event id, across skus', () => {
  const deps = setup();
  handleStockReceived({ eventId: 'wh-30', sku: 'lamp-07', quantity: 2 }, deps);
  handleStockReceived({ eventId: 'wh-31', sku: 'desk-22', quantity: 7 }, deps);
  handleStockReceived({ eventId: 'wh-31', sku: 'desk-22', quantity: 7 }, deps);
  handleStockReceived({ eventId: 'wh-30', sku: 'lamp-07', quantity: 2 }, deps);
  expect(deps.inventory.available('lamp-07')).toBe(2);
  expect(deps.inventory.available('desk-22')).toBe(7);
});
