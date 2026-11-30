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

/** Parse a finite number into an exact decimal: value = int / 10^scale. */
function toDecimal(n: number): { int: bigint; scale: number } {
  const s = String(n);
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(s);
  if (!m) throw new RangeError(`Invalid number: ${s}`);
  const frac = m[3] ?? '';
  let int = BigInt(m[2] + frac);
  let scale = frac.length - Number(m[4] ?? 0);
  if (scale < 0) {
    int *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { int: m[1] ? -int : int, scale };
}

/** Round-half-up of n/d for n >= 0, d > 0. */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

function percentOf(cents: bigint, pct: number): bigint {
  const { int, scale } = toDecimal(pct);
  return divRound(cents * int, 100n * 10n ** BigInt(scale));
}

function nonNegFinite(v: unknown, name: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
    throw new RangeError(`${name} must be a non-negative finite number`);
  }
  return v;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('invalid options');
  const discount = nonNegFinite(options.discountPercent ?? 0, 'discountPercent');
  if (discount > 100) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const unitPrice = nonNegFinite(item.unitPrice, 'unitPrice');
    const rate = nonNegFinite(item.taxRatePercent ?? 0, 'taxRatePercent');
    const quantity = item.quantity;
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const p = toDecimal(unitPrice);
    if (p.scale > 2) throw new RangeError('unitPrice has more than 2 decimal places');
    const priceCents = p.int * 10n ** BigInt(2 - p.scale);
    const line = priceCents * BigInt(quantity);
    const lineDiscount = percentOf(line, discount);
    subtotal += line;
    discountTotal += lineDiscount;
    tax += percentOf(line - lineDiscount, rate);
  }
  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
  for (const v of Object.values(out)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('amount too large');
  }
  return out;
}
