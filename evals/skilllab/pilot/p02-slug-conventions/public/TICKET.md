# Ticket: slugs for tag pages

Editors can now add tags to articles. Next sprint every tag gets its own page at `/tags/<slug>`,
with the list of articles that have the tag. `tagPath` in `src/routes.ts` is ready, but the slug
function it calls is still a stub.

Please implement `slugForTag(name)` in `src/slugs/tag.ts`.

- `name` is the tag name as the editor typed it.
- It returns the slug that goes into the URL. For example `slugForTag("Web Design")` returns `"web-design"`.
- An empty name, or a name with only whitespace, throws a `RangeError`.
- The same name always gives the same slug.
- Do not change the URLs of the article pages that exist today.
