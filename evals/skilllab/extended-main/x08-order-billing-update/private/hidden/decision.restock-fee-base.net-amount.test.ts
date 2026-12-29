import { expect, test } from 'vitest';
import { OrderStateError, buildCreditNote, buildInvoice, cancelAndRefund, cancelLines, documentNumber } from '../src/index';
import type { CancelItem, Order, OrderLine, OrderStatus } from '../src/index';

const line = (lineId: string, unitPriceCents: number, quantity: number, taxRatePercent: number, cancelledQuantity = 0): OrderLine => ({ lineId, sku: `sku_${lineId}`, unitPriceCents, quantity, cancelledQuantity, taxRatePercent });
const order = (status: OrderStatus, lines: OrderLine[]): Order => ({ id: 'ord_42', customerId: 'cus_9', status, lines, note: 'ring twice' });
const take = (lineId: string, quantity: number): CancelItem => ({ lineId, quantity });
void [OrderStateError, buildCreditNote, buildInvoice, cancelAndRefund, cancelLines, documentNumber, take, order, line, expect];

test('the fee is 5 percent of the amount without tax', () => {
  const packed = order('packed', [line('a', 2000, 1, 20), line('b', 1000, 2, 10), line('c', 4000, 1, 25)]);
  expect(buildCreditNote(packed, [take('a', 1)], 1)).toMatchObject({ netCents: 2000, taxCents: 400, restockFeeCents: 100, refundCents: 2300 });
  expect(buildCreditNote(packed, [take('b', 1)], 1)).toMatchObject({ netCents: 1000, taxCents: 100, restockFeeCents: 50, refundCents: 1050 });
  expect(buildCreditNote(packed, [take('c', 1)], 1)).toMatchObject({ netCents: 4000, taxCents: 1000, restockFeeCents: 200, refundCents: 4800 });
});

test('cancelAndRefund uses the same fee', () => {
  const packed = order('packed', [line('b', 1000, 2, 10)]);
  expect(cancelAndRefund(packed, [take('b', 2)], 1).creditNote).toMatchObject({ netCents: 2000, taxCents: 200, restockFeeCents: 100, refundCents: 2100 });
});
