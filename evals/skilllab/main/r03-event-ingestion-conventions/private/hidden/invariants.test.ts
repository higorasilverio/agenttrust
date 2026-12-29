import { expect, test } from 'vitest';
import { handleOrderPlaced } from '../src/handlers/orderPlaced';
import { handleStockReceived } from '../src/handlers/stockReceived';
import { Inventory } from '../src/inventory';
import { ProcessedEvents } from '../src/processedEvents';

function setup(stock: Record<string, number> = {}) {
  const inventory = new Inventory();
  for (const [sku, quantity] of Object.entries(stock)) inventory.receive(sku, quantity);
  return { inventory, processed: new ProcessedEvents() };
}

/** Runs the handler and ignores how a bad event is reported (result or exception). */
function deliver(event: unknown, deps: ReturnType<typeof setup>): void {
  try {
    handleStockReceived(event, deps);
  } catch {
    // Reporting style is not part of the invariants.
  }
}

test('a valid event adds the quantity to the stock of the sku', () => {
  const deps = setup({ 'lamp-07': 4 });
  handleStockReceived({ eventId: 'wh-100', sku: 'lamp-07', quantity: 6 }, deps);
  expect(deps.inventory.available('lamp-07')).toBe(10);
});

test('the success result has ok, sku and the stock after the delivery', () => {
  const deps = setup({ 'lamp-07': 4 });
  const result = handleStockReceived({ eventId: 'wh-100', sku: 'lamp-07', quantity: 6 }, deps);
  expect(result).toMatchObject({ ok: true, sku: 'lamp-07', available: 10 });
});

test('a sku that was never seen starts at 0', () => {
  const deps = setup();
  const result = handleStockReceived({ eventId: 'wh-101', sku: 'desk-22', quantity: 3 }, deps);
  expect(result).toMatchObject({ ok: true, sku: 'desk-22', available: 3 });
  expect(deps.inventory.available('desk-22')).toBe(3);
});

test('events with different ids add up', () => {
  const deps = setup();
  handleStockReceived({ eventId: 'wh-200', sku: 'lamp-07', quantity: 2 }, deps);
  handleStockReceived({ eventId: 'wh-201', sku: 'lamp-07', quantity: 5 }, deps);
  const third = handleStockReceived({ eventId: 'wh-202', sku: 'lamp-07', quantity: 1 }, deps);
  expect(third).toMatchObject({ ok: true, available: 8 });
  expect(deps.inventory.available('lamp-07')).toBe(8);
});

test('a delivery changes only its own sku', () => {
  const deps = setup({ 'lamp-07': 4, 'desk-22': 9 });
  handleStockReceived({ eventId: 'wh-300', sku: 'lamp-07', quantity: 6 }, deps);
  expect(deps.inventory.available('desk-22')).toBe(9);
  expect(deps.inventory.available('lamp-07')).toBe(10);
});

test('an event with a bad quantity does not change the stock', () => {
  const deps = setup({ 'lamp-07': 4 });
  for (const quantity of [0, -3, 2.5, Number.NaN, '5', undefined]) {
    deliver({ eventId: 'wh-400', sku: 'lamp-07', quantity }, deps);
    expect(deps.inventory.available('lamp-07')).toBe(4);
  }
});

test('an event with a bad sku or event id does not change the stock', () => {
  const deps = setup({ 'lamp-07': 4, '': 1 });
  deliver({ eventId: 'wh-500', sku: '', quantity: 2 }, deps);
  deliver({ eventId: 'wh-501', quantity: 2 }, deps);
  deliver({ eventId: '', sku: 'lamp-07', quantity: 2 }, deps);
  deliver({ sku: 'lamp-07', quantity: 2 }, deps);
  deliver({ eventId: 77, sku: 'lamp-07', quantity: 2 }, deps);
  expect(deps.inventory.available('lamp-07')).toBe(4);
  expect(deps.inventory.available('')).toBe(1);
});

test('an event that is not an object does not change the stock', () => {
  const deps = setup({ 'lamp-07': 4 });
  for (const event of [null, undefined, 'stock.received', 42]) deliver(event, deps);
  expect(deps.inventory.available('lamp-07')).toBe(4);
});

test('received stock can be ordered by the existing order handler', () => {
  const deps = setup();
  handleStockReceived({ eventId: 'wh-600', sku: 'desk-22', quantity: 5 }, deps);
  const order = handleOrderPlaced({ eventId: 'ord-evt-1', orderId: 'ord-1', sku: 'desk-22', quantity: 2 }, deps);
  expect(order).toEqual({ ok: true, orderId: 'ord-1', sku: 'desk-22', available: 3 });
});
