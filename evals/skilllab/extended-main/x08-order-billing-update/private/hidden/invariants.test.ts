import { expect, test } from 'vitest';
import { OrderStateError, buildCreditNote, buildInvoice, cancelAndRefund, cancelLines, documentNumber } from '../src/index';
import type { CancelItem, Order, OrderLine, OrderStatus } from '../src/index';

const line = (lineId: string, unitPriceCents: number, quantity: number, taxRatePercent: number, cancelledQuantity = 0): OrderLine => ({ lineId, sku: `sku_${lineId}`, unitPriceCents, quantity, cancelledQuantity, taxRatePercent });
const order = (status: OrderStatus, lines: OrderLine[]): Order => ({ id: 'ord_42', customerId: 'cus_9', status, lines, note: 'ring twice' });
const take = (lineId: string, quantity: number): CancelItem => ({ lineId, quantity });
void [OrderStateError, buildCreditNote, buildInvoice, cancelAndRefund, cancelLines, documentNumber, take, order, line, expect];

const basket = (status: OrderStatus): Order => order(status, [line('a', 1000, 3, 20), line('b', 250, 4, 0), line('c', 4000, 1, 10, 0)]);

test('cancelLines raises the cancelled quantity of the named lines only', () => {
  const result = cancelLines(basket('paid'), [take('b', 3), take('a', 1)]);
  expect(result).toEqual({ id: 'ord_42', customerId: 'cus_9', status: 'paid', note: 'ring twice', lines: [line('a', 1000, 3, 20, 1), line('b', 250, 4, 0, 3), line('c', 4000, 1, 10, 0)] });
  expect(cancelLines(basket('packed'), [take('c', 1)])).toEqual({ ...basket('packed'), lines: [line('a', 1000, 3, 20), line('b', 250, 4, 0), line('c', 4000, 1, 10, 1)] });
});

test('a second cancel adds to the first one', () => {
  const first = cancelLines(basket('paid'), [take('a', 1)]);
  const second = cancelLines(first, [take('a', 2), take('b', 1)]);
  expect(second.lines.map((item) => item.cancelledQuantity)).toEqual([3, 1, 0]);
  expect(second.status).toBe('paid');
});

test('the order becomes cancelled only when every line is fully cancelled', () => {
  expect(cancelLines(basket('paid'), [take('a', 3), take('b', 4)]).status).toBe('paid');
  expect(cancelLines(basket('packed'), [take('a', 3), take('b', 4), take('c', 1)]).status).toBe('cancelled');
  expect(cancelLines(basket('paid'), [take('c', 1), take('b', 4), take('a', 3)]).status).toBe('cancelled');
  const partly = order('packed', [line('a', 500, 5, 0, 3), line('b', 100, 2, 0, 2)]);
  expect(cancelLines(partly, [take('a', 1)]).status).toBe('packed');
  expect(cancelLines(partly, [take('a', 2)]).status).toBe('cancelled');
  const inSteps = cancelLines(cancelLines(basket('paid'), [take('a', 3)]), [take('b', 4)]);
  expect(inSteps.status).toBe('paid');
  expect(cancelLines(inSteps, [take('c', 1)]).status).toBe('cancelled');
});

test('a shipped or cancelled order throws an OrderStateError, also with bad items', () => {
  for (const status of ['shipped', 'cancelled'] as const) {
    for (const items of [[take('a', 1)], [], [take('nope', 1)], [take('a', 99)], [take('a', 1), take('a', 1)]]) {
      expect(() => cancelLines(basket(status), items)).toThrow(OrderStateError);
      expect(() => buildCreditNote(basket(status), items, 1)).toThrow(OrderStateError);
      expect(() => cancelAndRefund(basket(status), items, 1)).toThrow(OrderStateError);
    }
  }
});

test('bad items throw a RangeError in all three functions', () => {
  const bad: CancelItem[][] = [[], [take('nope', 1)], [take('a', 1), take('nope', 1)], [take('a', 1), take('a', 1)], [take('a', 0)], [take('a', -1)], [take('a', 1.5)], [take('a', Number.NaN)], [take('a', 4)], [take('b', 1), take('c', 2)]];
  for (const status of ['paid', 'packed'] as const) {
    for (const items of bad) {
      expect(() => cancelLines(basket(status), items)).toThrow(RangeError);
      expect(() => buildCreditNote(basket(status), items, 1)).toThrow(RangeError);
      expect(() => cancelAndRefund(basket(status), items, 1)).toThrow(RangeError);
    }
  }
});

test('units that were cancelled before cannot be cancelled again', () => {
  const partly = order('paid', [line('a', 500, 5, 0, 3), line('b', 100, 2, 0, 2)]);
  for (const items of [[take('a', 3)], [take('a', 5)], [take('b', 1)], [take('a', 1), take('b', 2)]]) {
    expect(() => cancelLines(partly, items)).toThrow(RangeError);
    expect(() => buildCreditNote(partly, items, 1)).toThrow(RangeError);
    expect(() => cancelAndRefund(partly, items, 1)).toThrow(RangeError);
  }
  expect(cancelLines(partly, [take('a', 2)]).lines[0]?.cancelledQuantity).toBe(5);
  const afterFirst = cancelLines(order('paid', [line('a', 500, 5, 0)]), [take('a', 4)]);
  expect(() => cancelLines(afterFirst, [take('a', 2)])).toThrow(RangeError);
});

test('a bad sequence throws a RangeError', () => {
  for (const sequence of [0, -1, 1.5, Number.NaN]) {
    expect(() => buildCreditNote(basket('paid'), [take('a', 1)], sequence)).toThrow(RangeError);
    expect(() => cancelAndRefund(basket('paid'), [take('a', 1)], sequence)).toThrow(RangeError);
  }
});

test('a credit note of a paid order has no fee', () => {
  expect(buildCreditNote(basket('paid'), [take('b', 2), take('a', 1)], 1)).toEqual({
    number: 'CN-ord_42-001',
    orderId: 'ord_42',
    lines: [
      { lineId: 'b', quantity: 2, netCents: 500, taxCents: 0 },
      { lineId: 'a', quantity: 1, netCents: 1000, taxCents: 200 },
    ],
    netCents: 1500,
    taxCents: 200,
    restockFeeCents: 0,
    refundCents: 1700,
  });
});

test('the credit note number comes from documentNumber', () => {
  expect(buildCreditNote(basket('paid'), [take('a', 1)], 7).number).toBe(documentNumber('CN', 'ord_42', 7));
  expect(buildCreditNote(basket('packed'), [take('a', 1)], 123).number).toBe('CN-ord_42-123');
});

test('a credit note of a packed order keeps 5 percent as fee', () => {
  expect(buildCreditNote(basket('packed'), [take('b', 4)], 2)).toEqual({
    number: 'CN-ord_42-002',
    orderId: 'ord_42',
    lines: [{ lineId: 'b', quantity: 4, netCents: 1000, taxCents: 0 }],
    netCents: 1000,
    taxCents: 0,
    restockFeeCents: 50,
    refundCents: 950,
  });
  const taxed = buildCreditNote(basket('packed'), [take('a', 2), take('c', 1)], 3);
  expect(taxed.netCents).toBe(6000);
  expect(taxed.taxCents).toBe(800);
  expect(taxed.restockFeeCents).toBeGreaterThan(0);
  expect(taxed.refundCents).toBe(taxed.netCents + taxed.taxCents - taxed.restockFeeCents);
});

test('a small tax amount is rounded half up on a single line', () => {
  const single = order('paid', [line('x', 150, 1, 7), line('y', 33, 1, 19), line('z', 149, 1, 7)]);
  expect(buildCreditNote(single, [take('x', 1)], 1)).toMatchObject({ netCents: 150, taxCents: 11, refundCents: 161 });
  expect(buildCreditNote(single, [take('y', 1)], 1)).toMatchObject({ netCents: 33, taxCents: 6, refundCents: 39 });
  expect(buildCreditNote(single, [take('z', 1)], 1)).toMatchObject({ netCents: 149, taxCents: 10, refundCents: 159 });
});

test('a full cancel of a paid order refunds exactly the invoice', () => {
  const full = basket('paid');
  const invoice = buildInvoice(full, 1);
  const note = buildCreditNote(full, full.lines.map((item) => take(item.lineId, item.quantity)), 1);
  expect(note.netCents).toBe(invoice.netCents);
  expect(note.taxCents).toBe(invoice.taxCents);
  expect(note.refundCents).toBe(invoice.totalCents);
});

test('cancelAndRefund gives the new order and the credit note of the old order', () => {
  for (const status of ['paid', 'packed'] as const) {
    const before = basket(status);
    const items = [take('b', 4), take('c', 1)];
    const result = cancelAndRefund(before, items, 4);
    expect(result.order).toEqual(cancelLines(before, items));
    expect(result.creditNote).toEqual(buildCreditNote(before, items, 4));
  }
  const last = order('packed', [line('a', 2000, 1, 0)]);
  const done = cancelAndRefund(last, [take('a', 1)], 1);
  expect(done.order.status).toBe('cancelled');
  expect(done.creditNote).toMatchObject({ netCents: 2000, restockFeeCents: 100, refundCents: 1900 });
});

test('the inputs are not changed', () => {
  const input = basket('packed');
  const copy = structuredClone(input);
  const items = [take('a', 2), take('b', 1)];
  const itemsCopy = structuredClone(items);
  const result = cancelLines(input, items);
  buildCreditNote(input, items, 1);
  cancelAndRefund(input, items, 1);
  expect(input).toEqual(copy);
  expect(items).toEqual(itemsCopy);
  expect(result).not.toBe(input);
  expect(result.lines).not.toBe(input.lines);
});
