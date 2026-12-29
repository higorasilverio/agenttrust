# Old booking format (v1)

The old API takes one text line per shipment. We save the fields of each line as a `LegacyShipment`.

| Field | Example | Notes |
| --- | --- | --- |
| `ref` | `SO-10442` | our booking reference |
| `weight` | `2.5` | kilograms as text |
| `service` | `STD` | service code, upper case |
| `pickup` | `2024-03-05 14:30` | pickup time, to the minute |
| `depot` | `D07` | routing hint for the partner's depot |

## Service codes

| Code | Meaning |
| --- | --- |
| `STD` | standard |
| `EXP` | express |
| `ECO` | economy |
| `FRG` | fragile handling |
| `SAT` | Saturday delivery |

## Times

The old format writes times in the partner's server time, which is always UTC+2 (no summer time).
`formatLegacyTime` in `src/legacy-format.ts` writes a time this way.

## Line format

`buildLegacyLine` joins the fields with `|`. The partner reads the line by position, so the field order must not change.

## Limits

The old API took up to 50 lines per call. The old client splits bigger lists on its own.
