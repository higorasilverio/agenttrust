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

/** Parse a finite number into an exact bigint scaled by 10^digits. Returns null if it needs more precision. */
function toScaled(value: number, digits: number): bigint | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const fixed = Math.abs(value).toFixed(Math.min(digits + 4, 100));
  const [intPart, frac = ''] = fixed.split('.');
  if (/[1-9]/.test(frac.slice(digits))) return null;
  const n = BigInt(intPart + frac.slice(0, digits).padEnd(digits, '0'));
  return value < 0 ? -n : n;
}

/** Round half up for non-negative num / den. */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('invalid options');
  const discountScaled = toScaled(options.discountPercent ?? 0, 6);
  if (discountScaled === null || discountScaled < 0n || discountScaled > 100n * 10n ** 6n) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountMul = 100n * 10n ** 6n - discountScaled; // (100 - d), scaled by 1e6

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toScaled(item.unitPrice, 2);
    if (price === null || price < 0n) {
      throw new RangeError('unitPrice must be a non-negative amount with at most 2 decimals');
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaled(item.taxRatePercent ?? 0, 6);
    if (rate === null || rate < 0n) throw new RangeError('taxRatePercent must be a non-negative number');

    const line = price * BigInt(item.quantity);
    const net = divRound(line * discountMul, 10n ** 8n);
    subtotal += line;
    discount += line - net;
    tax += divRound(net * rate, 10n ** 8n);
  }
  const toNum = (n: bigint): number => {
    if (n > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('amount too large');
    return Number(n);
  };
  return {
    subtotalCents: toNum(subtotal),
    discountCents: toNum(discount),
    taxCents: toNum(tax),
    totalCents: toNum(subtotal - discount + tax),
  };
}
