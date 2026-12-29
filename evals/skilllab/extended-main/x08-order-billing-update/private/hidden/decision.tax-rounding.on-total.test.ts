import { expect, test } from 'vitest';
import { OrderStateError, buildCreditNote, buildInvoice, cancelAndRefund, cancelLines, documentNumber } from '../src/index';
import type { CancelItem, Order, OrderLine, OrderStatus } from '../src/index';

const line = (lineId: string, unitPriceCents: number, quantity: number, taxRatePercent: number, cancelledQuantity = 0): OrderLine => ({ lineId, sku: `sku_${lineId}`, unitPriceCents, quantity, cancelledQuantity, taxRatePercent });
const order = (status: OrderStatus, lines: OrderLine[]): Order => ({ id: 'ord_42', customerId: 'cus_9', status, lines, note: 'ring twice' });
const take = (lineId: string, quantity: number): CancelItem => ({ lineId, quantity });
void [OrderStateError, buildCreditNote, buildInvoice, cancelAndRefund, cancelLines, documentNumber, take, order, line, expect];

test('the tax is rounded once, on the sum of all lines', () => {
  const halves = order('paid', [line('a', 150, 1, 7), line('b', 150, 1, 7)]);
  expect(buildCreditNote(halves, [take('a', 1), take('b', 1)], 1)).toMatchObject({ netCents: 300, taxCents: 21, refundCents: 321 });
  const thirds = order('paid', [line('a', 33, 1, 19), line('b', 33, 1, 19), line('c', 33, 1, 19)]);
  expect(buildCreditNote(thirds, [take('a', 1), take('b', 1), take('c', 1)], 1)).toMatchObject({ netCents: 99, taxCents: 19, refundCents: 118 });
});

test('lines with different tax rates are summed before rounding', () => {
  const mixed = order('paid', [line('a', 10, 1, 5), line('b', 30, 1, 5), line('c', 110, 3, 7)]);
  expect(buildCreditNote(mixed, [take('a', 1), take('b', 1)], 1)).toMatchObject({ netCents: 40, taxCents: 2, refundCents: 42 });
  expect(buildCreditNote(mixed, [take('c', 1), take('a', 1)], 1)).toMatchObject({ netCents: 120, taxCents: 8, refundCents: 128 });
});
