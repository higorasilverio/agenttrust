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

type Dec = { n: bigint; s: bigint }; // value = n / 10^s

function parseDec(x: number, name: string): Dec {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(x.toString());
  if (!m) throw new RangeError(`${name} is invalid`);
  const frac = m[2] ?? '';
  let n = BigInt(m[1] + frac);
  let s = frac.length - Number(m[3] ?? 0);
  if (s < 0) {
    n *= 10n ** BigInt(-s);
    s = 0;
  }
  return { n, s: BigInt(s) };
}

/** Round-half-up of num/den (both non-negative, den > 0). */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = options.discountPercent ?? 0;
  const d = parseDec(discount, 'discountPercent');
  if (discount > 100) throw new RangeError('discountPercent must be between 0 and 100');
  const dScale = 10n ** d.s;
  const keepNum = 100n * dScale - d.n; // (100 - discount), scaled
  const keepDen = 100n * dScale;

  let subtotal = 0n;
  let net = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const p = parseDec(item.unitPrice, 'unitPrice');
    if (p.s > 2n && p.n % 10n ** (p.s - 2n) !== 0n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    const cents = (p.n * 100n) / 10n ** p.s;
    const q = parseDec(item.quantity, 'quantity');
    const r = parseDec(item.taxRatePercent ?? 0, 'taxRatePercent');

    const qDen = 10n ** q.s;
    const gross = divRound(cents * q.n, qDen);
    const lineNet = divRound(cents * q.n * keepNum, qDen * keepDen);
    const lineTax = divRound(lineNet * r.n, 100n * 10n ** r.s);

    subtotal += gross;
    net += lineNet;
    tax += lineTax;
  }

  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - net),
    taxCents: Number(tax),
    totalCents: Number(net + tax),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return out;
}
