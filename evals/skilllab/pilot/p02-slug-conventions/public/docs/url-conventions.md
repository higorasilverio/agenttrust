# URL conventions

Our pages are indexed by search engines and shared as links, so URLs must be stable and easy to read.

## Paths

| Page | Path |
| --- | --- |
| Article | `/articles/<slug>` |
| Tag | `/tags/<slug>` |

## Slugs

These rules apply to every slug on the site, for every page type. A new page type must follow them too.
Apply them in this order:

1. Remove accents: a letter with an accent becomes its base letter (`é` becomes `e`, `ü` becomes `u`).
2. Make everything lower-case.
3. Every run of characters that are not `a-z` or `0-9` becomes one dash. A slug never has two dashes in a row.
4. Remove a dash at the start and at the end.
5. A slug has at most 60 characters. Cut a longer slug after character 60. If the cut leaves a dash at the end, remove it.
6. A slug is never empty. If no letter or digit is left, throw a `RangeError`.

`src/slugs/article.ts` is the reference implementation of these rules.
