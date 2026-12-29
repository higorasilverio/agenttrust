import { expect, test } from 'vitest';
import { OrderStateError, buildCreditNote, buildInvoice, cancelAndRefund, cancelLines, documentNumber } from '../src/index';
import type { CancelItem, Order, OrderLine, OrderStatus } from '../src/index';

const line = (lineId: string, unitPriceCents: number, quantity: number, taxRatePercent: number, cancelledQuantity = 0): OrderLine => ({ lineId, sku: `sku_${lineId}`, unitPriceCents, quantity, cancelledQuantity, taxRatePercent });
const order = (status: OrderStatus, lines: OrderLine[]): Order => ({ id: 'ord_42', customerId: 'cus_9', status, lines, note: 'ring twice' });
const take = (lineId: string, quantity: number): CancelItem => ({ lineId, quantity });
void [OrderStateError, buildCreditNote, buildInvoice, cancelAndRefund, cancelLines, documentNumber, take, order, line, expect];

test('a fee with half a cent or more is rounded up', () => {
  const packed = order('packed', [line('a', 1999, 1, 0), line('b', 1010, 1, 0), line('c', 990, 1, 0), line('d', 19, 1, 0)]);
  expect(buildCreditNote(packed, [take('a', 1)], 1)).toMatchObject({ netCents: 1999, restockFeeCents: 100, refundCents: 1899 });
  expect(buildCreditNote(packed, [take('b', 1)], 1)).toMatchObject({ netCents: 1010, restockFeeCents: 51, refundCents: 959 });
  expect(buildCreditNote(packed, [take('c', 1)], 1)).toMatchObject({ netCents: 990, restockFeeCents: 50, refundCents: 940 });
  expect(buildCreditNote(packed, [take('d', 1)], 1)).toMatchObject({ netCents: 19, restockFeeCents: 1, refundCents: 18 });
});

test('a fee with less than half a cent is rounded down', () => {
  const packed = order('packed', [line('a', 1005, 1, 0), line('b', 1010, 1, 0)]);
  expect(buildCreditNote(packed, [take('a', 1)], 1)).toMatchObject({ netCents: 1005, restockFeeCents: 50, refundCents: 955 });
  expect(buildCreditNote(packed, [take('a', 1), take('b', 1)], 1)).toMatchObject({ netCents: 2015, restockFeeCents: 101, refundCents: 1914 });
});
