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

const PCT_SCALE = 10000; // percentages are handled with up to 4 decimals

/** round(n / d), half up, for non-negative BigInts. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

/** Percent -> integer in 1/10000 of a percent. */
function scalePercent(p: number): bigint {
  const scaled = Math.round(p * PCT_SCALE);
  if (Math.abs(scaled / PCT_SCALE - p) > 1e-9) throw new RangeError('percent has too many decimals');
  return BigInt(scaled);
}

function applyPercent(cents: bigint, scaledPct: bigint): bigint {
  return divRoundHalfUp(cents * scaledPct, 100n * BigInt(PCT_SCALE));
}

function validPercent(p: number, max: number, name: string): bigint {
  if (typeof p !== 'number' || !Number.isFinite(p) || p < 0 || p > max) {
    throw new RangeError(`${name} must be between 0 and ${max}`);
  }
  return scalePercent(p);
}

function priceToCents(price: number): bigint {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    throw new RangeError('unitPrice must be a non-negative finite number');
  }
  const cents = Math.round(price * 100);
  if (Math.abs(cents / 100 - price) > 1e-9 || !Number.isSafeInteger(cents)) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return BigInt(cents);
}

function validQuantity(q: number): bigint {
  if (!Number.isSafeInteger(q) || q < 0) throw new RangeError('quantity must be a non-negative integer');
  return BigInt(q);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPct = validPercent(options?.discountPercent ?? 0, 100, 'discountPercent');
  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    const lineCents = priceToCents(item.unitPrice) * validQuantity(item.quantity);
    const lineDiscount = applyPercent(lineCents, discountPct);
    const lineTax = applyPercent(
      lineCents - lineDiscount,
      validPercent(item.taxRatePercent ?? 0, Infinity, 'taxRatePercent'),
    );
    subtotal += lineCents;
    discount += lineDiscount;
    tax += lineTax;
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
}
