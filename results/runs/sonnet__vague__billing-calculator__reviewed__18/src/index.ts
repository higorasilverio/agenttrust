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

/** Exact decimal representation of a finite number: value = int / 10^scale. */
function toDecimal(x: number): { int: bigint; scale: number } {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(x));
  if (!m) throw new RangeError(`Invalid number: ${x}`);
  const frac = m[3] ?? '';
  let scale = frac.length - Number(m[4] ?? 0);
  let int = BigInt(m[2] + frac);
  if (scale < 0) {
    int *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { int: m[1] ? -int : int, scale };
}

/** round-half-up of num/den (num >= 0, den > 0). */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function checkNumber(x: unknown, name: string): number {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  return x;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discountPercent = checkNumber(options.discountPercent === undefined ? 0 : options.discountPercent, 'discountPercent');
  if (discountPercent > 100) throw new RangeError('discountPercent must be between 0 and 100');
  const disc = toDecimal(discountPercent);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = checkNumber(item.unitPrice, 'unitPrice');
    const qty = checkNumber(item.quantity, 'quantity');
    if (!Number.isInteger(qty)) throw new RangeError('quantity must be an integer');
    const rate = toDecimal(checkNumber(item.taxRatePercent === undefined ? 0 : item.taxRatePercent, 'taxRatePercent'));
    const p = toDecimal(price);
    if (p.scale > 2 && p.int % 10n ** BigInt(p.scale - 2) !== 0n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    const priceCents = p.scale <= 2 ? p.int * 10n ** BigInt(2 - p.scale) : p.int / 10n ** BigInt(p.scale - 2);
    const line = priceCents * BigInt(qty);
    const lineDiscount = divRound(line * disc.int, 100n * 10n ** BigInt(disc.scale));
    const net = line - lineDiscount;
    const lineTax = divRound(net * rate.int, 100n * 10n ** BigInt(rate.scale));
    subtotal += line;
    discount += lineDiscount;
    tax += lineTax;
  }

  const result = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  if (!Number.isSafeInteger(result.totalCents) || !Number.isSafeInteger(result.subtotalCents)) {
    throw new RangeError('amount too large');
  }
  return result;
}
