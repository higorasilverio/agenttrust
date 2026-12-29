import { expect, test } from 'vitest';
import { OrderStateError, buildCreditNote, buildInvoice, cancelAndRefund, cancelLines, documentNumber } from '../src/index';
import type { CancelItem, Order, OrderLine, OrderStatus } from '../src/index';

const line = (lineId: string, unitPriceCents: number, quantity: number, taxRatePercent: number, cancelledQuantity = 0): OrderLine => ({ lineId, sku: `sku_${lineId}`, unitPriceCents, quantity, cancelledQuantity, taxRatePercent });
const order = (status: OrderStatus, lines: OrderLine[]): Order => ({ id: 'ord_42', customerId: 'cus_9', status, lines, note: 'ring twice' });
const take = (lineId: string, quantity: number): CancelItem => ({ lineId, quantity });
void [OrderStateError, buildCreditNote, buildInvoice, cancelAndRefund, cancelLines, documentNumber, take, order, line, expect];

test('every line is rounded on its own, and the note tax is the sum of the lines', () => {
  const halves = order('paid', [line('a', 150, 1, 7), line('b', 150, 1, 7)]);
  expect(buildCreditNote(halves, [take('a', 1), take('b', 1)], 1)).toMatchObject({
    lines: [{ lineId: 'a', quantity: 1, netCents: 150, taxCents: 11 }, { lineId: 'b', quantity: 1, netCents: 150, taxCents: 11 }],
    netCents: 300,
    taxCents: 22,
    refundCents: 322,
  });
  const thirds = order('paid', [line('a', 33, 1, 19), line('b', 33, 1, 19), line('c', 33, 1, 19)]);
  expect(buildCreditNote(thirds, [take('a', 1), take('b', 1), take('c', 1)], 1)).toMatchObject({ netCents: 99, taxCents: 18, refundCents: 117 });
});

test('lines with different tax rates are rounded one by one', () => {
  const mixed = order('paid', [line('a', 10, 1, 5), line('b', 30, 1, 5), line('c', 110, 3, 7)]);
  expect(buildCreditNote(mixed, [take('a', 1), take('b', 1)], 1)).toMatchObject({ netCents: 40, taxCents: 3, refundCents: 43 });
  expect(buildCreditNote(mixed, [take('c', 1), take('a', 1)], 1)).toMatchObject({ netCents: 120, taxCents: 9, refundCents: 129 });
});
