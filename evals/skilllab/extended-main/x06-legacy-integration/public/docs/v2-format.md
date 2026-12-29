# New booking format (v2)

The new API takes JSON. One call holds a list of shipments, up to 200 (`MAX_BATCH`).

| Field | Example | Notes |
| --- | --- | --- |
| `reference` | `SO-10442` | our booking reference |
| `weightGrams` | `2500` | whole grams |
| `service` | `standard` | `standard`, `express` or `economy`. May be `null` only when `legacyService` is set. |
| `legacyService` | `FRG` | optional. An old service code. The partner's staff handle such a shipment by hand. Leave the field out for a shipment with a normal `service`. |
| `pickupAt` | `2024-03-05T12:30:00.000Z` | UTC, ISO 8601 with milliseconds |

The partner finds the depot on its own. There is no depot field.

## Skipped records

A migration can leave records out. Each one is reported as a `SkippedRecord`: its position in the input (the first record is 0), its `ref` as it was given, and a reason.

## Errors

`BatchError` is for a batch that is not processed at all. Its `indexes` list holds positions in the input (the first record is 0), in rising order. It is empty when the problem is not about single records.

## Auth

Every call needs the API key header. The HTTP layer adds it. Nothing in this module deals with it.
