# Ticket: parse duration strings

The job scheduler config has a `timeout` field in milliseconds. People type the number by hand and get it
wrong: last week a 90 minute timeout was saved as 90 ms. We want to accept short strings like `1h 30m`.

Please implement `parseDuration(text)` in `src/index.ts`. It returns the duration in milliseconds, as a number.

- The text is one or more parts. A part is a number directly followed by a unit, with nothing between them: `30m`.
- The units are `d` (24 hours), `h`, `m` (minutes), `s` and `ms`. Lower-case only. There are no other units.
- The number is one or more digits (`0` to `9`). No sign, no decimal point, no exponent. Leading zeros are fine: `05m` is 5 minutes.
- A number can be as big as it likes: `90m` and `36h` are valid. Nothing is carried over to a bigger unit.
- Parts go from the biggest unit to the smallest: `d`, `h`, `m`, `s`, `ms`. A unit can be left out. A unit can be used only once.
- Parts can be separated by spaces or tabs, any amount of them, or by nothing: `1h30m` and `1h   30m` mean the same. Spaces and tabs at the start and at the end are ignored.
- A total of zero is valid: `0s` returns `0`.
- Every other text throws a `SyntaxError`. This includes an empty text, a text with only spaces, an unknown unit, a number with no unit, an upper-case unit, a wrong order and a repeated unit.
- The total can be at most 365 days (31,536,000,000 ms). A valid text with a bigger total throws a `RangeError`.
- The syntax is checked first: a text that is not valid and is also too big throws a `SyntaxError`.
