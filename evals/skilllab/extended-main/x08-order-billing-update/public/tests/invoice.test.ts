import { expect, test } from 'vitest';
import { buildInvoice, documentNumber, formatCents, markPacked, openQuantity, roundHalfUp } from '../src/index';
import type { Order, OrderLine } from '../src/index';

const line = (lineId: string, unitPriceCents: number, quantity: number, taxRatePercent: number, cancelledQuantity = 0): OrderLine => ({ lineId, sku: `sku_${lineId}`, unitPriceCents, quantity, cancelledQuantity, taxRatePercent });
const order = (lines: OrderLine[]): Order => ({ id: 'ord_7', customerId: 'cus_1', status: 'paid', lines });

test('documentNumber pads the sequence to three digits', () => {
  expect(documentNumber('INV', 'ord_7', 1)).toBe('INV-ord_7-001');
  expect(documentNumber('CN', 'ord_7', 12)).toBe('CN-ord_7-012');
});

test('buildInvoice sums the lines', () => {
  const invoice = buildInvoice(order([line('a', 1000, 2, 19), line('b', 250, 4, 7)]), 1);
  expect(invoice).toEqual({
    number: 'INV-ord_7-001',
    orderId: 'ord_7',
    lines: [
      { lineId: 'a', quantity: 2, netCents: 2000, taxCents: 380 },
      { lineId: 'b', quantity: 4, netCents: 1000, taxCents: 70 },
    ],
    netCents: 3000,
    taxCents: 450,
    totalCents: 3450,
  });
});

test('buildInvoice leaves out lines with no open units', () => {
  const invoice = buildInvoice(order([line('a', 1000, 2, 19, 2), line('b', 250, 4, 7, 1)]), 2);
  expect(invoice.lines).toEqual([{ lineId: 'b', quantity: 3, netCents: 750, taxCents: 53 }]);
});

test('openQuantity and markPacked', () => {
  expect(openQuantity(line('a', 100, 5, 0, 2))).toBe(3);
  expect(markPacked(order([line('a', 100, 1, 0)])).status).toBe('packed');
});

test('money helpers', () => {
  expect(roundHalfUp(10.5)).toBe(11);
  expect(roundHalfUp(10.49)).toBe(10);
  expect(formatCents(1490)).toBe('14.90');
});
