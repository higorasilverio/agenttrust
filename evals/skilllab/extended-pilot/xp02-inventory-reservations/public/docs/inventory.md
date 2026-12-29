# Inventory

## On hand

`onHand` is the number of units that are physically in the warehouse, per SKU.
The warehouse system sends new numbers after every goods receipt and every shipment.

## Holds

A hold blocks units for one order while the customer is in checkout.
A hold lasts 15 minutes. When the order is paid, the order service turns the hold into a shipment.
Old holds are removed by a cleanup job once per hour. Until then they stay in the list.

## Safety buffer

Some SKUs have a safety buffer (`safetyQty` in the catalog). Stock counts are sometimes wrong for small items, so we keep these units back.
The buffer is for store pickup and for replacing damaged goods. Checkout must not sell it.

## Available stock

Available stock is what a customer can still reserve.

Available stock = on hand, minus the units in active holds, minus the safety buffer of the SKU.

After a stock correction this number can be negative. We show 0 then.

## Packs

Purchasing orders some SKUs in packs. `packSize` says how many units are in one pack.
Customers always buy single units.

## Cycle counts

Every Monday the warehouse counts one aisle by hand and corrects `onHand`. This module does not deal with it.

## Returns

Returned goods are checked first. They are added to `onHand` by the warehouse system, not by us.
