export type OrderStatus = 'paid' | 'packed' | 'shipped' | 'cancelled';

export type OrderLine = {
  lineId: string;
  sku: string;
  unitPriceCents: number;
  /** Units the customer ordered. */
  quantity: number;
  /** Units that were cancelled so far. From 0 to `quantity`. */
  cancelledQuantity: number;
  /** Tax rate of this line in whole percent, for example 7 or 19. */
  taxRatePercent: number;
};

export type Order = {
  id: string;
  customerId: string;
  status: OrderStatus;
  lines: OrderLine[];
  /** Free text from the customer for the warehouse. */
  note?: string;
};

/** One entry of a cancel request: how many units of which line. */
export type CancelItem = {
  lineId: string;
  quantity: number;
};

export type InvoiceLine = {
  lineId: string;
  quantity: number;
  netCents: number;
  taxCents: number;
};

export type Invoice = {
  number: string;
  orderId: string;
  lines: InvoiceLine[];
  netCents: number;
  taxCents: number;
  totalCents: number;
};

export type CreditNoteLine = {
  lineId: string;
  /** Units cancelled with this credit note. */
  quantity: number;
  netCents: number;
  taxCents: number;
};

export type CreditNote = {
  number: string;
  orderId: string;
  lines: CreditNoteLine[];
  netCents: number;
  taxCents: number;
  restockFeeCents: number;
  /** What the customer gets back. */
  refundCents: number;
};
