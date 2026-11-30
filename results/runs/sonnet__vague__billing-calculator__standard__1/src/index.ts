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

type Dec = { n: bigint; d: bigint }; // exact decimal n/d

function toDec(x: number, name: string): Dec {
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new RangeError(`${name} must be a finite number`);
  let s = String(x);
  if (/e/i.test(s)) s = x.toFixed(20).replace(/0+$/, '');
  const neg = s.startsWith('-');
  if (neg) s = s.slice(1);
  const [i, f = ''] = s.split('.');
  const n = BigInt(i + f) * (neg ? -1n : 1n);
  return { n, d: 10n ** BigInt(f.length) };
}

/** Round n/d half up (n >= 0, d > 0). */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const disc = toDec(options?.discountPercent ?? 0, 'discountPercent');
  if (disc.n < 0n || disc.n > 100n * disc.d) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (!item || typeof item !== 'object') throw new RangeError('invalid item');
    const price = toDec(item.unitPrice, 'unitPrice');
    if (price.n < 0n || price.d > 100n) throw new RangeError('unitPrice must be >= 0 with at most 2 decimal places');
    const cents = (price.n * 100n) / price.d;
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toDec(item.taxRatePercent ?? 0, 'taxRatePercent');
    if (rate.n < 0n) throw new RangeError('taxRatePercent must be >= 0');

    const line = cents * BigInt(item.quantity);
    const lineDiscount = divRound(line * disc.n, 100n * disc.d);
    const lineTax = divRound((line - lineDiscount) * rate.n, 100n * rate.d);
    subtotal += line;
    discount += lineDiscount;
    tax += lineTax;
  }
  const out = [subtotal, discount, tax, subtotal - discount + tax].map(Number);
  if (!out.every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return { subtotalCents: out[0], discountCents: out[1], taxCents: out[2], totalCents: out[3] };
}
