# Ticket: move shipment bookings to the partner's new format

Our carrier partner turns off the old booking API next quarter. We still have many bookings saved in the old format (see `docs/legacy-format.md`). Before we send them again, they must be in the new format (see `docs/v2-format.md`).

Please implement `migrateBatch(records)` in `src/migrate.ts`. It takes old records and returns `{ shipments, skipped }`.

- `reference` is the old `ref`, unchanged.
- `weightGrams`: the old `weight` is kilograms as text, with a dot and up to 3 decimals (`"2.5"`, `"0.075"`, `"12"`). It must be more than zero. Convert it to whole grams.
- `service`: use the table `LEGACY_SERVICES` in `src/legacy-format.ts`.
- `pickupAt`: the old `pickup` text as the new format wants it. Use `toIsoUtc`.
- `depot` is not sent any more. Leave it out.
- Some old service codes have no match in the new format. They are `null` in `LEGACY_SERVICES`.
- Some saved records are broken: an empty `ref`, a `weight` or `pickup` that cannot be read (or is not a real date and time), or a service code that is not in `LEGACY_SERVICES` at all.
- The same `ref` twice in one batch: the first record is used. Every later one goes to `skipped` with the reason `duplicate`.
- A batch with more than `MAX_BATCH` records throws a `BatchError` with an empty `indexes` list. Nothing is converted.
- `shipments` and `skipped` keep the order of the input. An empty batch gives two empty lists.
- The function is pure. It does not change its input.

The old client in `src/legacy-client.ts` stays until the partner turns the old API off. Please do not change it.
