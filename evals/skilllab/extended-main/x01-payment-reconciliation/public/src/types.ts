export type Invoice = {
  /** For example "INV-1042". */
  id: string;
  customerId: string;
  amountCents: number;
  /** ISO date. Collections uses it. Matching does not. */
  dueDate: string;
};

/** One line of the bank export: one transfer that arrived. */
export type BankLine = {
  id: string;
  /** Free text typed by the customer. */
  reference: string;
  amountCents: number;
  /** ISO date the money arrived. */
  valueDate: string;
};

export type InvoiceStatus = 'open' | 'partial' | 'settled' | 'overpaid';

export type InvoiceResult = {
  invoiceId: string;
  amountCents: number;
  paidCents: number;
  /** paidCents minus amountCents. */
  differenceCents: number;
  status: InvoiceStatus;
};

export type UnmatchedReason = 'no-reference' | 'unknown-invoice' | 'already-matched';

export type UnmatchedLine = { lineId: string; reason: UnmatchedReason };

export type Report = { invoices: InvoiceResult[]; unmatched: UnmatchedLine[] };
