import { expect, test } from 'vitest';
import { handleOrderPlaced } from '../src/handlers/orderPlaced';
import { handleStockReceived } from '../src/handlers/stockReceived';
import { Inventory } from '../src/inventory';
import { ProcessedEvents } from '../src/processedEvents';

const setup = () => ({ inventory: new Inventory(), processed: new ProcessedEvents() });
const delivery = { eventId: 'evt-1', sku: 'chair-01', quantity: 4 };

test('a delivery adds stock, starting at 0 for a new sku', () => {
  const deps = setup();
  expect(handleStockReceived(delivery, deps)).toEqual({ ok: true, sku: 'chair-01', available: 4 });
  expect(handleStockReceived({ ...delivery, eventId: 'evt-2' }, deps)).toEqual({ ok: true, sku: 'chair-01', available: 8 });
  expect(deps.inventory.available('chair-01')).toBe(8);
});

test('an invalid payload returns INVALID_PAYLOAD, changes nothing and is not saved', () => {
  const deps = setup();
  const broken = [
    null,
    undefined,
    'text',
    {},
    { ...delivery, eventId: '' },
    { ...delivery, sku: '' },
    { ...delivery, sku: 7 },
    { ...delivery, quantity: 0 },
    { ...delivery, quantity: -1 },
    { ...delivery, quantity: 1.5 },
    { ...delivery, quantity: '4' },
    { ...delivery, quantity: NaN },
  ];
  for (const event of broken) {
    expect(handleStockReceived(event, deps)).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });
  }
  expect(deps.inventory.available('chair-01')).toBe(0);
  expect(deps.processed.size).toBe(0);
});

test('a redelivered event returns the stored result and adds nothing', () => {
  const deps = setup();
  const first = handleStockReceived(delivery, deps);
  handleStockReceived({ ...delivery, eventId: 'evt-2' }, deps);
  expect(handleStockReceived(delivery, deps)).toEqual(first);
  expect(deps.inventory.available('chair-01')).toBe(8);
});

test('an event id already used by another event type is not processed again', () => {
  const deps = setup();
  const rejected = handleOrderPlaced({ eventId: 'evt-1', orderId: 'ord-1', sku: 'chair-01', quantity: 1 }, deps);
  expect(handleStockReceived(delivery, deps)).toEqual(rejected);
  expect(deps.inventory.available('chair-01')).toBe(0);
});
