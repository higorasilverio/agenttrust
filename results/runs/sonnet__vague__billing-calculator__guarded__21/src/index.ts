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

const SCALE = 1_000_000; // percent values keep 6 decimal places

function scaled(value: number, name: string, max?: number): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (max !== undefined && value > max)) {
    throw new RangeError(`Invalid ${name}: ${value}`);
  }
  const n = Math.round(value * SCALE);
  if (Math.abs(value * SCALE - n) > 1e-3) throw new RangeError(`Invalid ${name}: ${value}`);
  return BigInt(n);
}

/** round half up of num/den (num >= 0, den > 0) */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('Invalid options');
  const discount = scaled(options.discountPercent ?? 0, 'discountPercent', 100);
  const PCT = 100n * BigInt(SCALE);
  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('Invalid item');
    const price = scaled(item.unitPrice, 'unitPrice'); // dollars * 1e6
    if (price % 10_000n !== 0n) throw new RangeError(`Invalid unitPrice: ${item.unitPrice}`);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`Invalid quantity: ${item.quantity}`);
    }
    const rate = scaled(item.taxRatePercent ?? 0, 'taxRatePercent');
    const line = (price / 10_000n) * BigInt(item.quantity);
    const lineDiscount = divRound(line * discount, PCT);
    const lineTax = divRound((line - lineDiscount) * rate, PCT);
    subtotal += line;
    discountTotal += lineDiscount;
    tax += lineTax;
  }
  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discountTotal + tax),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('Amount too large');
  return out;
}
