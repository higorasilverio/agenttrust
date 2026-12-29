# Shipping

## Zones

Every delivery address belongs to one zone. The address service gives us the zone code.

| Zone | Base fee | Per kg | Free shipping from |
| --- | --- | --- | --- |
| `domestic` | 4.90 | 1.20 | 50.00 |
| `regional` | 8.90 | 2.10 | 90.00 |
| `remote` | 14.90 | 3.40 | never |

The numbers live in `src/rates.ts`. Change them there, not in checkout.

## Parcels

The warehouse packs an order into one or more parcels and weighs each parcel in grams.
A parcel is never heavier than 30 kg. A heavier order is split into more parcels before it gets to us.

Carriers charge by the started kilogram.

## Money

All amounts are whole cents. `formatCents` turns cents into text for the checkout page. Never do math on that text.

## Customs forms

Parcels to the `remote` zone need a customs form. The warehouse prints it. Nothing in this module deals with it.

## Tracking

The carrier gives a tracking number when the parcel is handed over. The notification service stores it and sends it to the customer.
