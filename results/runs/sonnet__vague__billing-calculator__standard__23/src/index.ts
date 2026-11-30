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

type Dec = { n: bigint; s: number }; // value = n / 10^s

function toDec(v: unknown, name: string): Dec {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(v));
  if (!m) throw new RangeError(`${name} is invalid`);
  const frac = m[2] ?? '';
  let s = frac.length - Number(m[3] ?? 0);
  let n = BigInt(m[1] + frac);
  if (s < 0) {
    n *= 10n ** BigInt(-s);
    s = 0;
  }
  return { n, s };
}

/** Round-half-up of num/den (num >= 0, den > 0). */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options invalid');
  const disc = toDec(options.discountPercent ?? 0, 'discountPercent');
  const keepDen = 100n * 10n ** BigInt(disc.s);
  if (disc.n > keepDen) throw new RangeError('discountPercent must be between 0 and 100');
  const keepNum = keepDen - disc.n;

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toDec(item.unitPrice, 'unitPrice');
    if (price.s > 2) throw new RangeError('unitPrice has more than 2 decimal places');
    const qty = toDec(item.quantity, 'quantity');
    const rate = toDec(item.taxRatePercent ?? 0, 'taxRatePercent');

    const line = divRound(price.n * qty.n * 100n, 10n ** BigInt(price.s + qty.s));
    const net = divRound(line * keepNum, keepDen);
    subtotal += line;
    discount += line - net;
    tax += divRound(net * rate.n, 100n * 10n ** BigInt(rate.s));
  }
  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return out;
}
