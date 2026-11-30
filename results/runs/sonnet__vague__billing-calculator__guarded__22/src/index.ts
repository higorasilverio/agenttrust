export type LineItem = {
  /** Dollars, at most 2 decimal places. */
  unitPrice: number;
  quantity: number;
  /** Example: 8.25 means 8.25%. Default 0. */
  taxRatePercent?: number;
};

export type InvoiceOptions = {
  /** 0 to 100. Default 0. */
  discountPercent?: number;
};

export type Invoice = {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
};

type Dec = { int: bigint; scale: number };

function toDec(value: unknown, name: string): Dec {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  let s = String(value);
  if (/e/i.test(s)) s = value.toFixed(20).replace(/0+$/, '').replace(/\.$/, '');
  const [i, f = ''] = s.split('.');
  return { int: BigInt(i + f), scale: f.length };
}

/** Round-half-up of n/d for non-negative n and positive d. */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

const pow10 = (n: number): bigint => 10n ** BigInt(n);

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = toDec(options.discountPercent ?? 0, 'discountPercent');
  if (discount.int > 100n * pow10(discount.scale)) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toDec(item.unitPrice, 'unitPrice');
    if (price.scale > 2) throw new RangeError('unitPrice has more than 2 decimal places');
    const qty = toDec(item.quantity, 'quantity');
    const rate = toDec(item.taxRatePercent ?? 0, 'taxRatePercent');

    const line = divRound(price.int * qty.int * 100n, pow10(price.scale + qty.scale));
    const lineDiscount = divRound(line * discount.int, 100n * pow10(discount.scale));
    const lineTax = divRound((line - lineDiscount) * rate.int, 100n * pow10(rate.scale));
    subtotal += line;
    discountTotal += lineDiscount;
    tax += lineTax;
  }
  const total = subtotal - discountTotal + tax;
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
