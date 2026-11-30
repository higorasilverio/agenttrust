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

/** Exact decimal: value = n / 10^s */
type Dec = { n: bigint; s: number };

function toDec(x: number): Dec {
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(x));
  if (!m) throw new RangeError('Invalid number');
  const frac = m[2] ?? '';
  let s = frac.length - Number(m[3] ?? 0);
  let n = BigInt(m[1] + frac);
  if (s < 0) {
    n *= 10n ** BigInt(-s);
    s = 0;
  }
  return { n, s };
}

function num(v: unknown, name: string, max = Infinity): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) {
    throw new RangeError(`Invalid ${name}`);
  }
  return v;
}

/** Round-half-up of a/b for non-negative a and positive b. */
function divRound(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('Invalid options');
  const discount = toDec(num(options.discountPercent ?? 0, 'discountPercent', 100));

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('Invalid item');
    const price = toDec(num(item.unitPrice, 'unitPrice'));
    if (price.s > 2) throw new RangeError('unitPrice has more than 2 decimal places');
    const qty = toDec(num(item.quantity, 'quantity'));
    if (qty.n % 10n ** BigInt(qty.s) !== 0n) throw new RangeError('quantity must be a whole number');
    const rate = toDec(num(item.taxRatePercent ?? 0, 'taxRatePercent'));

    // Line subtotal in cents (exact; only rounds if quantity is fractional).
    const line = divRound(price.n * qty.n * 100n, 10n ** BigInt(price.s + qty.s));
    // Discounted line is rounded half up to the cent; discount is the remainder.
    const keepScaled = 100n * 10n ** BigInt(discount.s) - discount.n; // (100 - d) * 10^s
    const net = divRound(line * keepScaled, 100n * 10n ** BigInt(discount.s));
    const disc = line - net;
    const t = divRound(net * rate.n, 100n * 10n ** BigInt(rate.s));

    subtotal += line;
    discountTotal += disc;
    tax += t;
  }

  const total = subtotal - discountTotal + tax;
  const out = [subtotal, discountTotal, tax, total].map(Number);
  if (!out.every(Number.isSafeInteger)) throw new RangeError('Amount too large');
  return { subtotalCents: out[0], discountCents: out[1], taxCents: out[2], totalCents: out[3] };
}
