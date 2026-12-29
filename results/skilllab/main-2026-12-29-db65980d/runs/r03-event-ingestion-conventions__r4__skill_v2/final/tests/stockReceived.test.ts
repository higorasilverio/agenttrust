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
    { ...valid, eventId: 7 },
    { ...valid, sku: '' },
    { ...valid, sku: undefined },
    ...[0, -1, 1.5, '1', NaN, Infinity].map((quantity) => ({ ...valid, quantity })),
  ];
  for (const event of broken) {
    expect(handleStockReceived(event, deps)).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });
  }
  expect(deps.inventory.available('chair-01')).toBe(0);
  expect(deps.processed.size).toBe(0);
});

test('a repeated event id returns the stored result and adds nothing', () => {
  const deps = setup();
  const event = { eventId: 'evt-1', sku: 'chair-01', quantity: 4 };
  const first = handleStockReceived(event, deps);
  handleStockReceived({ eventId: 'evt-2', sku: 'chair-01', quantity: 1 }, deps);
  expect(handleStockReceived(event, deps)).toEqual(first);
  expect(deps.inventory.available('chair-01')).toBe(5);
});

test('received stock can be ordered', () => {
  const deps = setup();
  handleStockReceived({ eventId: 'evt-1', sku: 'chair-01', quantity: 4 }, deps);
  const result = handleOrderPlaced({ eventId: 'evt-2', orderId: 'ord-1', sku: 'chair-01', quantity: 3 }, deps);
  expect(result).toEqual({ ok: true, orderId: 'ord-1', sku: 'chair-01', available: 1 });
});
