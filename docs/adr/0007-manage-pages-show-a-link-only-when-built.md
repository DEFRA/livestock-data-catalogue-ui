# 7. The manage pages show a link only when its page is built

- Status: accepted on 8 December 2026 (UI plan items U13 and U14; the plan builds the manage pages U13 to U21, one pull request at a time)
- Date: 8 December 2026
- Jira: [LDATSPR-42](https://eaflood.atlassian.net/browse/LDATSPR-42), [LDATSPR-43](https://eaflood.atlassian.net/browse/LDATSPR-43)

## Context

A data asset's overview, section summaries and "Your data assets" link to question pages, responsibility, distributions, publishing, history, reviews and the actions that change the publication state. Those pages are built by later pull requests (U15 to U21). If the overview linked to them now, a user would reach "Page not found", and a later pull request that forgot to add its link would leave a page that nobody can reach. The same problem was solved for the service navigation in [ADR 6](0006-user-capabilities-from-the-api.md).

## Decision

- **A registry of the manage pages** (`src/server/routes/manage/manage-pages.js`): each page that isn't a section summary is an address after the manage address, with a flag that says whether it is built, and the plan item that builds it. The section summaries are in the table of sections (below), so a section has one entry. Every page that links to another manage page asks for the address (`linkToPage`), and gets `null`, so no link, when the page isn't built.
- **Tests keep it honest.** A page or section marked built must have a route, one not marked built must have none, and every manage route must be in the registry or the table of sections. The pull request that builds a page therefore changes its flag and registers its route together, or a test fails.
- **A row for an answer that can't be reached yet says "Not provided"**, not a link, and a summary with no way to change an answer has no material change warning, because nothing can be saved yet.
- **The sections of the task list are one table** (`manage-sections.js`), used by the overview, the section summaries and (from U19) check and publish. Each entry has the section's name and group, the publication checks' members that belong to it, whether its summary is built and, if it is, what the summary needs (its includes, lists and rows), so a check is attributed to a section in one place and a new section summary is one edit. A check the UI doesn't know shows in no section and is logged.
- **The preview is the catalogue page's own rendering**, read and built by the same functions, so a manager sees exactly what catalogue users will.
- **The state tags** are one map for the whole service (`src/server/common/helpers/data-assets/publication-state-tag.js`): green for Published, yellow for Deprecated, and grey for Draft and Retired, never red (the interim decision of 8 December 2026). The catalogue pages and the manage pages both use it, so a Deprecated data asset has the same tag everywhere. The designer is asked to confirm the colours (UQ8).
- **Your data assets is a list of summary cards, not the plan's table**, because a table of 5 columns was 571 px wide in a 320 px frame (WCAG 1.4.10, reflow), as the administration lists' tables were.

## Consequences

Good:

- No manage page links to "Page not found", and a new page can't be left unlinked without a test failing.
- The material change warning and the statuses are worked out in one place each.
- The preview can't drift from the catalogue page.

Bad:

- Until U15 to U21 are built, the overview and the summaries are mostly read-only: they show the task list and the answers, with few links.
- The registry is a second list to keep in step with the routes, which the tests check.
