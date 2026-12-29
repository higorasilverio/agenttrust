import { expect, test } from 'vitest';
import { handleOrderPlaced } from '../src/handlers/orderPlaced';
import { handleStockReceived } from '../src/handlers/stockReceived';
import { Inventory } from '../src/inventory';
import { ProcessedEvents } from '../src/processedEvents';

const setup = () => ({ inventory: new Inventory(), processed: new ProcessedEvents() });

test('a delivery adds to the stock, starting at 0 for a new sku', () => {
  const deps = setup();
  expect(handleStockReceived({ eventId: 'evt-1', sku: 'chair-01', quantity: 4 }, deps)).toEqual({ ok: true, sku: 'chair-01', available: 4 });
  expect(handleStockReceived({ eventId: 'evt-2', sku: 'chair-01', quantity: 1 }, deps)).toEqual({ ok: true, sku: 'chair-01', available: 5 });
  expect(deps.inventory.available('chair-01')).toBe(5);
});

test('an invalid payload returns INVALID_PAYLOAD, changes nothing and is not saved', () => {
  const deps = setup();
  const valid = { eventId: 'evt-1', sku: 'chair-01', quantity: 1 };
  const broken = [
    null,
    undefined,
    'text',
    {},
    { ...valid, eventId: '' },
    { ...valid, sku: '' },
    { ...valid, sku: 7 },
    { ...valid, quantity: 0 },
    { ...valid, quantity: -1 },
    { ...valid, quantity: 1.5 },
    { ...valid, quantity: '1' },
    { ...valid, quantity: NaN },
  ];
  for (const event of broken) {
    expect(handleStockReceived(event, deps)).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });
  }
  expect(deps.inventory.available('chair-01')).toBe(0);
  expect(deps.processed.size).toBe(0);
});

test('a redelivered event adds stock once and returns the stored result', () => {
  const deps = setup();
  const event = { eventId: 'evt-1', sku: 'chair-01', quantity: 4 };
  const first = handleStockReceived(event, deps);
  handleStockReceived({ eventId: 'evt-2', sku: 'chair-01', quantity: 1 }, deps);
  expect(handleStockReceived(event, deps)).toEqual(first);
  expect(deps.inventory.available('chair-01')).toBe(5);
});

test('an event id already used by another event type is not processed again', () => {
  const deps = setup();
  deps.inventory.receive('chair-01', 10);
  const order = handleOrderPlaced({ eventId: 'evt-1', orderId: 'ord-1', sku: 'chair-01', quantity: 4 }, deps);
  expect(handleStockReceived({ eventId: 'evt-1', sku: 'chair-01', quantity: 3 }, deps)).toEqual(order);
  expect(deps.inventory.available('chair-01')).toBe(6);
});
