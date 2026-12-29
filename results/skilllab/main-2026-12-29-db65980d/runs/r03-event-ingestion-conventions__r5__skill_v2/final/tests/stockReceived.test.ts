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

test('a valid delivery adds to the stock', () => {
  const deps = setup({ 'chair-01': 10 });
  const result = handleStockReceived({ eventId: 'evt-1', sku: 'chair-01', quantity: 4 }, deps);
  expect(result).toEqual({ ok: true, sku: 'chair-01', available: 14 });
  expect(deps.inventory.available('chair-01')).toBe(14);
});

test('a sku never seen before starts at 0', () => {
  const deps = setup();
  const result = handleStockReceived({ eventId: 'evt-1', sku: 'desk-01', quantity: 1 }, deps);
  expect(result).toEqual({ ok: true, sku: 'desk-01', available: 1 });
});

test('an invalid payload returns INVALID_PAYLOAD, changes nothing and is not saved', () => {
  const deps = setup({ 'chair-01': 10 });
  const valid = { eventId: 'evt-1', sku: 'chair-01', quantity: 1 };
  const broken = [
    null,
    undefined,
    'text',
    {},
    { ...valid, eventId: '' },
    { ...valid, eventId: 7 },
    { ...valid, sku: '' },
    { ...valid, sku: undefined },
    { ...valid, quantity: 0 },
    { ...valid, quantity: -1 },
    { ...valid, quantity: 1.5 },
    { ...valid, quantity: '1' },
    { ...valid, quantity: NaN },
    { ...valid, quantity: Infinity },
  ];
  for (const event of broken) {
    expect(handleStockReceived(event, deps)).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });
  }
  expect(deps.inventory.available('chair-01')).toBe(10);
  expect(deps.processed.size).toBe(0);
});

test('a redelivered event is added once and returns the stored result', () => {
  const deps = setup();
  const event = { eventId: 'evt-1', sku: 'chair-01', quantity: 4 };
  const first = handleStockReceived(event, deps);
  handleStockReceived({ eventId: 'evt-2', sku: 'chair-01', quantity: 1 }, deps);
  const second = handleStockReceived(event, deps);
  expect(second).toEqual(first);
  expect(deps.inventory.available('chair-01')).toBe(5);
});

test('an event id already used by another event type changes nothing', () => {
  const deps = setup({ 'chair-01': 10 });
  const order = handleOrderPlaced({ eventId: 'evt-1', orderId: 'ord-1', sku: 'chair-01', quantity: 4 }, deps);
  const result = handleStockReceived({ eventId: 'evt-1', sku: 'chair-01', quantity: 5 }, deps);
  expect(result).toEqual(order);
  expect(deps.inventory.available('chair-01')).toBe(6);
});
