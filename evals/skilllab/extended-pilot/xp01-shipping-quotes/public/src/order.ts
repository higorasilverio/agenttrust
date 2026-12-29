/** An order as checkout sends it. Other services use this type too. */
export type Order = {
  id: string;
  /** Sum of the item prices, in cents. */
  subtotalCents: number;
  /** Order discount in cents. The promotions service has already checked it. */
  discountCents: number;
  /** Priced by the gift service. Shipping does not use it. */
  giftWrap: boolean;
  /** One entry per parcel: the weight in grams. */
  parcelsGrams: number[];
};
