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

/** Exact rational from a finite number's decimal representation. */
function toFrac(n: number): [bigint, bigint] {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(n));
  if (!m) throw new RangeError(`Invalid number: ${n}`);
  const frac = m[3] ?? '';
  let num = BigInt(m[2] + frac);
  const exp = Number(m[4] ?? 0) - frac.length;
  let den = 1n;
  if (exp >= 0) num *= 10n ** BigInt(exp);
  else den = 10n ** BigInt(-exp);
  return [m[1] ? -num : num, den];
}

/** Round a/b (a >= 0, b > 0) half up to an integer. */
function roundHalfUp(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

function check(v: unknown, name: string, max = Infinity): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) {
    throw new RangeError(`Invalid ${name}: ${String(v)}`);
  }
  return v;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discount = check(options?.discountPercent ?? 0, 'discountPercent', 100);
  const [dn, dd] = toFrac(discount);

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('Invalid item');
    const [pn, pd] = toFrac(check(item.unitPrice, 'unitPrice'));
    if ((pn * 100n) % pd !== 0n) throw new RangeError('unitPrice has more than 2 decimals');
    const priceCents = (pn * 100n) / pd;
    const [qn, qd] = toFrac(check(item.quantity, 'quantity'));
    const [tn, td] = toFrac(check(item.taxRatePercent ?? 0, 'taxRatePercent'));

    const line = roundHalfUp(priceCents * qn, qd);
    const net = roundHalfUp(line * (100n * dd - dn), 100n * dd);
    const lineTax = roundHalfUp(net * tn, 100n * td);

    subtotal += line;
    discountTotal += line - net;
    tax += lineTax;
  }

  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
  for (const v of Object.values(out)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('Amount too large');
  }
  return out;
}
