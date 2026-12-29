export type SubscriptionStatus = 'active' | 'ending' | 'ended';

export type Subscription = {
  id: string;
  customerId: string;
  planId: string;
  /** Day number of the day the customer first subscribed. */
  startedOn: number;
  /** Day number of the first day of the current period. */
  periodStart: number;
  /** Day number of the first day of the next period. */
  periodEnd: number;
  status: SubscriptionStatus;
  /** Plan that takes over at the next renewal. null = none. */
  pendingPlanId: string | null;
  /** Day number the subscription stops. null while nobody has cancelled. */
  endsOn: number | null;
};

/** The result of one billing action. */
export type Change = {
  subscription: Subscription;
  /** Money we take now, in cents. */
  chargeCents: number;
  /** Money we give back now, in cents. */
  refundCents: number;
};
