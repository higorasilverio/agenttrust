# Ticket: reserve stock when a customer starts checkout

Two customers can buy the last unit today, because we only lower the stock when the order is paid. We want to put a hold on stock when checkout starts. The stock rules are in `docs/inventory.md`. The hold type and the catalog are already in `src/`.

Please implement `availableQty(state, sku, nowMs)` in `src/stock.ts` and `reserve(state, request, nowMs)` in `src/reserve.ts`.

- `availableQty` returns the available stock of one SKU at `nowMs`, in units. It is never below 0.
- A SKU with no entry in `state.onHand` has 0 on hand. Holds of other SKUs do not count.
- `reserve` checks the available stock of `request.sku` at `nowMs`.
  - Enough stock: it returns `ok: true`, the new `hold` and the new `state`. The hold ends `HOLD_MS` after `nowMs`. The new state has the same `onHand`, all old holds in the same order, and the new hold at the end.
  - Not enough stock: it returns `ok: false` and the `available` number. Nothing is reserved.
- The SKU must be in the catalog. `skuInfo` already throws a `RangeError` for an unknown SKU.
- `request.qty` is a whole number, 1 or more. `nowMs` is a whole number, 0 or more. Any other value throws a `RangeError`.
- Both functions are pure. They do not change their inputs.

Pack sizes are for the purchasing team. Checkout always sends units.
