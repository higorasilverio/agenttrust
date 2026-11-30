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

/**
 * Converts `value` to an integer scaled by 10^decimals, rejecting values that
 * are non-finite, outside [min, max], or have more than `decimals` decimal places.
 */
function toScaledInteger(
  value: unknown,
  name: string,
  min: number,
  max: number,
  decimals: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  if (value < min || value > max) {
    throw new RangeError(`${name} must be between ${min} and ${max}`);
  }
  const scaled = value * 10 ** decimals;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6) {
    throw new RangeError(`${name} must have at most ${decimals} decimal places`);
  }
  return rounded;
}

/** Integer division rounding half up (numer and denom must be non-negative). */
function divRoundHalfUp(numer: bigint, denom: bigint): bigint {
  return (2n * numer + denom) / (2n * denom);
}

function toSafeNumber(value: bigint, name: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(`${name} is too large to represent exactly`);
  }
  return Number(value);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  // Basis points: 1 percent = 100 units, so 8.25% = 825 and 100% = 10000.
  const discountBp = toScaledInteger(options.discountPercent ?? 0, 'discountPercent', 0, 100, 2);
  const discountRate = BigInt(discountBp);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`${label} must be an object`);
    }

    const unitCents = toScaledInteger(item.unitPrice, `${label}.unitPrice`, 0, Infinity, 2);
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const taxRateBp = toScaledInteger(item.taxRatePercent ?? 0, `${label}.taxRatePercent`, 0, 100, 2);

    // Each step is rounded half up to the cent, per line, as the accounting system does.
    const gross = BigInt(unitCents) * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(gross * discountRate, 10000n);
    const net = gross - lineDiscount;
    const lineTax = divRoundHalfUp(net * BigInt(taxRateBp), 10000n);

    subtotal += gross;
    discount += lineDiscount;
    tax += lineTax;
  }

  const total = subtotal - discount + tax;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotalCents'),
    discountCents: toSafeNumber(discount, 'discountCents'),
    taxCents: toSafeNumber(tax, 'taxCents'),
    totalCents: toSafeNumber(total, 'totalCents'),
  };
}
