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

function fail(msg: string): never {
  throw new RangeError(msg);
}

/** Exact decimal representation of a finite non-negative number as num/den. */
function toFraction(n: number): [bigint, bigint] {
  if (n >= 1e21) fail('Number too large');
  const [i, f = ''] = n.toFixed(20).split('.');
  const frac = f.replace(/0+$/, '');
  return [BigInt(i + frac), 10n ** BigInt(frac.length)];
}

/** Round-half-up of a/b for non-negative integers. */
function roundDiv(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) fail('items must be an array');
  if (options === null || typeof options !== 'object') fail('options must be an object');
  const discountPercent = options.discountPercent ?? 0;
  if (
    typeof discountPercent !== 'number' ||
    !Number.isFinite(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > 100
  ) {
    fail('discountPercent must be between 0 and 100');
  }
  const [dn, dd] = toFraction(discountPercent);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') fail('invalid item');
    const { unitPrice, quantity } = item;
    const rate = item.taxRatePercent ?? 0;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) fail('invalid unitPrice');
    const scaled = unitPrice * 100;
    const cents = Math.round(scaled);
    if (Math.abs(scaled - cents) > 1e-6 * Math.max(1, scaled)) fail('unitPrice has more than 2 decimal places');
    if (!Number.isSafeInteger(cents)) fail('unitPrice too large');
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
      fail('quantity must be a non-negative integer');
    }
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0) fail('invalid taxRatePercent');

    const gross = BigInt(cents) * BigInt(quantity);
    // Discount amount rounded half up to the cent, then tax on the discounted line.
    const lineDiscount = roundDiv(gross * dn, dd * 100n);
    const net = gross - lineDiscount;
    const [rn, rd] = toFraction(rate);
    const lineTax = roundDiv(net * rn, rd * 100n);
    subtotal += gross;
    discount += lineDiscount;
    tax += lineTax;
  }
  const total = subtotal - discount + tax;
  for (const v of [subtotal, discount, tax, total]) {
    if (v > BigInt(Number.MAX_SAFE_INTEGER)) fail('Result too large');
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
