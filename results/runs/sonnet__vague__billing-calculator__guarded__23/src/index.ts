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

/** Exact decimal as num / den (den is a power of 10), parsed from the shortest string form. */
function toDecimal(n: number): { num: bigint; den: bigint } {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(n));
  if (!m) throw new RangeError(`Invalid number: ${n}`);
  const frac = m[3] ?? '';
  const exp = Number(m[4] ?? 0) - frac.length;
  let num = BigInt(m[2] + frac);
  if (m[1]) num = -num;
  if (exp >= 0) return { num: num * 10n ** BigInt(exp), den: 1n };
  return { num, den: 10n ** BigInt(-exp) };
}

/** Round half up of a non-negative fraction. */
function roundDiv(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function check(value: unknown, name: string, min: number, max = Infinity): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a finite number between ${min} and ${max}`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = options?.discountPercent ?? 0;
  check(discountPercent, 'discountPercent', 0, 100);
  const disc = toDecimal(discountPercent);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const rate = item.taxRatePercent ?? 0;
    check(item.unitPrice, 'unitPrice', 0);
    check(item.quantity, 'quantity', 0);
    check(rate, 'taxRatePercent', 0);
    if (!Number.isInteger(item.quantity)) throw new RangeError('quantity must be an integer');
    const p = toDecimal(item.unitPrice);
    const priceCents = p.num * 100n;
    if (priceCents % p.den !== 0n) throw new RangeError('unitPrice has more than 2 decimal places');
    const line = (priceCents / p.den) * BigInt(item.quantity);
    const lineDiscount = roundDiv(line * disc.num, 100n * disc.den);
    const r = toDecimal(rate);
    const lineTax = roundDiv((line - lineDiscount) * r.num, 100n * r.den);
    subtotal += line;
    discount += lineDiscount;
    tax += lineTax;
  }
  const result: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  for (const v of Object.values(result)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('amount too large');
  }
  return result;
}
