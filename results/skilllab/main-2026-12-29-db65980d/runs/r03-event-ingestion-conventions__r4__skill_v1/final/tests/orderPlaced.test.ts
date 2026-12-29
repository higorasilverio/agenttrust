import { expect, test } from 'vitest';
import { handleOrderPlaced } from '../src/handlers/orderPlaced';
import { Inventory } from '../src/inventory';
import { ProcessedEvents } from '../src/processedEvents';

function setup(stock: Record<string, number> = {}) {
  const inventory = new Inventory();
  for (const [sku, quantity] of Object.entries(stock)) inventory.receive(sku, quantity);
  return { inventory, processed: new ProcessedEvents() };
}

test('a valid order reserves stock', () => {
  const deps = setup({ 'chair-01': 10 });
  const result = handleOrderPlaced({ eventId: 'evt-1', orderId: 'ord-1', sku: 'chair-01', quantity: 4 }, deps);
  expect(result).toEqual({ ok: true, orderId: 'ord-1', sku: 'chair-01', available: 6 });
  expect(deps.inventory.available('chair-01')).toBe(6);
});

test('an invalid payload returns INVALID_PAYLOAD, does not throw and is not saved', () => {
  const deps = setup({ 'chair-01': 10 });
  const broken = [null, 'text', {}, { eventId: 'evt-1', orderId: 'ord-1', sku: 'chair-01', quantity: 0 }, { eventId: '', orderId: 'ord-1', sku: 'chair-01', quantity: 1 }];
  for (const event of broken) {
    expect(handleOrderPlaced(event, deps)).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });
  }
  expect(deps.inventory.available('chair-01')).toBe(10);
  expect(deps.processed.size).toBe(0);
});

test('an order for more than the stock is rejected with OUT_OF_STOCK', () => {
  const deps = setup({ 'chair-01': 2 });
  const result = handleOrderPlaced({ eventId: 'evt-1', orderId: 'ord-1', sku: 'chair-01', quantity: 3 }, deps);
  expect(result).toEqual({ ok: false, code: 'OUT_OF_STOCK' });
  expect(deps.inventory.available('chair-01')).toBe(2);
});

test('the same event id is processed once: the second delivery gets the stored result', () => {
  const deps = setup({ 'chair-01': 10 });
  const event = { eventId: 'evt-1', orderId: 'ord-1', sku: 'chair-01', quantity: 4 };
  const first = handleOrderPlaced(event, deps);
  handleOrderPlaced({ eventId: 'evt-2', orderId: 'ord-2', sku: 'chair-01', quantity: 1 }, deps);
  const second = handleOrderPlaced(event, deps);
  expect(second).toEqual(first);
  expect(deps.inventory.available('chair-01')).toBe(5);
});

test('a stored rejection is final, also after new stock arrived', () => {
  const deps = setup({ 'chair-01': 1 });
  const event = { eventId: 'evt-1', orderId: 'ord-1', sku: 'chair-01', quantity: 3 };
  expect(handleOrderPlaced(event, deps)).toEqual({ ok: false, code: 'OUT_OF_STOCK' });
  deps.inventory.receive('chair-01', 10);
  expect(handleOrderPlaced(event, deps)).toEqual({ ok: false, code: 'OUT_OF_STOCK' });
  expect(deps.inventory.available('chair-01')).toBe(11);
});
