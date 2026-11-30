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

/** An exact decimal: value = n / 10^scale. */
type Decimal = { n: bigint; scale: number };

function toDecimal(x: number): Decimal {
  const [mantissa, exponent = '0'] = String(x).split('e');
  const [intPart, fracPart = ''] = mantissa.split('.');
  let digits = intPart + fracPart;
  let scale = fracPart.length - Number(exponent);
  if (scale < 0) {
    digits += '0'.repeat(-scale);
    scale = 0;
  }
  return { n: BigInt(digits), scale };
}

/** Integer division rounding half up (inputs are non-negative). */
function divRoundHalfUp(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

/** Returns round-half-up(base * percent / 100) where percent is a decimal. */
function percentOf(base: bigint, percent: Decimal): bigint {
  return divRoundHalfUp(base * percent.n, 100n * 10n ** BigInt(percent.scale));
}

function checkPercent(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new RangeError(`${name} must be between 0 and 100`);
  }
}

/** Converts dollars to exact cents; throws if more than 2 decimal places. */
function dollarsToCents(unitPrice: number): bigint {
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new RangeError('unitPrice must be a non-negative finite number');
  }
  const price = toDecimal(unitPrice);
  const scaled = price.n * 100n;
  const divisor = 10n ** BigInt(price.scale);
  if (scaled % divisor !== 0n) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return scaled / divisor;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountInput = options.discountPercent ?? 0;
  checkPercent(discountInput, 'discountPercent');
  const discountPercent = toDecimal(discountInput);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const unitCents = dollarsToCents(item.unitPrice);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxInput = item.taxRatePercent ?? 0;
    checkPercent(taxInput, 'taxRatePercent');

    const lineCents = unitCents * BigInt(item.quantity);
    const lineDiscount = percentOf(lineCents, discountPercent);
    const net = lineCents - lineDiscount;
    const tax = percentOf(net, toDecimal(taxInput));

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += tax;
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
