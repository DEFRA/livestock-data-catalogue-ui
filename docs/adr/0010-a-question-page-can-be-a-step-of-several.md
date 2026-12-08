# 10. A question page can be a step of several, and be about a record inside the data asset

- Status: accepted on 8 December 2026 (UI plan item U17)
- Date: 8 December 2026
- Jira: [LDATSPR-46](https://eaflood.atlassian.net/browse/LDATSPR-46)

## Context

[ADR 8](0008-question-pages-are-definitions.md) made every question page one definition, and
[ADR 9](0009-question-pages-can-save-inside-the-data-asset.md) let a definition save inside the data asset and be made
for what its address names. U17 adds 12 pages about a distribution (UI-PAGES.md section 5.7). They follow the same rules
(the revision check, what saving does to a published data asset, the "draft again" banner, a change someone else made
first), but differ in 6 ways:

- **Adding takes several pages.** A distribution is saved after its name, then each page updates it and goes on to the
  next, and the back link goes to the page before while adding (UI-PAGES.md section 1). A user who changes one answer from
  the summary goes back to the summary, and one who came from "Check before you publish" goes back there.
- **The saved answers are the distribution's**, not the data asset's: the name, the type, the broker address.
- **A page can create** (`POST`), **remove** (`DELETE`, with no document, and an answer that has only
  `meta.returnedToDraft`) and, for a new record, must leave a blank optional answer out because the API takes `null` only
  to change one.
- **One page saves in 2 calls**: a data service is added in a list of its own (no revision), then the distribution is
  linked to it (with the revision).
- **Some refusals are pages, not messages.** `DEPRECATED_CANNOT_ADD_DISTRIBUTION` and, for removing, `DEPRECATED_MUST_STAY_COMPLETE`
  are refusals the user can't fix on the form, but the second is a message on the form for every other page.
- **Choices are drawn in 2 new ways**: after an "or" divider (`NONE` for authentication, "None" and "Add a new data
  service" for the data service), and with a format's media type or a licence's version.

Writing each page as its own route would copy the rules of ADR 8 and 9 12 more times.

## Decision

A definition may say more, and `question-routes.js` still makes its routes:

- **`steps`** gives `previous` and `next`: each is a function that returns the manage page (a path with an ID in braces,
  and the ID) or `null`, from whether the user is adding, the address's parameters, what they answered and what the API
  saved. `question-address.js` turns a step into an address (checking the ID is a UUID, and that the page is built) and
  keeps the user in the flow with `?adding=yes` and `?return=publish`, which a page with steps accepts in its address and
  its form and every other page ignores or refuses. A step may start the flow (`isAdding`): the page that adds says the
  next page, for the distribution it just made, starts it. With no step the back link and a save lead where they did before.
- **`record`** is what the page's saved answers are read from, when it isn't the data asset (the distribution). A kind
  reads `data` as before: the page passes the record as `data`.
- **`save` may say more**: `method: 'delete'` sends no document; `leavesOutBlanks` leaves out a blank optional answer;
  `isOutsideDataAsset` sends no `If-Match`; `afterSave` is a second call that gets the first's answer and the revision,
  and its answer is the page's.
- **`refusals`** gives a page for a code, as a function of the page's context, shown before a message on a field.
- **New kinds** `address` (the API's own rules for a web address and, for a broker, the extra schemes) and `bytes` (spaces,
  commas and a typed unit ignored), and `dividedCode` and `otherChoices` on radios, a media type or a version as a choice's
  words, and every data service as a paged list (UD24).
- **A page about one distribution** is made by `distribution-page.js` from its last address part (`type`), so its address,
  its caption (the data asset and the distribution), its saved answers and its `PATCH` follow from the slug. The addresses
  page lists all 4 of its fields in the definition (so the form is checked for them) and asks for broker and topic only
  when the saved type is an event stream, so the form never offers what the API has cleared.

## Consequences

Good:

- The 12 pages are mostly data: a heading, a field and its words. The behaviour that must be the same (the revision, the
  warning, the banner, the 412) is still written once, and tested through the pages.
- The steps are in one file (`distribution-steps.js`) and a test checks they only lead to registered pages.
- Removing, creating and saving in 2 calls are available to U18 (information assets and related resources), which needs all
  three.

Bad:

- A definition now has more members, and the steps and `resolve` are functions, so a mistake is found by a test, not by the
  editor. The definitions test checks every member, address and step against the pinned contract and the registry.
- **A data service added on the 2-call page can't be undone if the second call is refused.** If it is a 412, the user is
  told it was added and sent to choose it, not to add it again; for any other refusal it stays in the shared list, as a
  keyword does, and is offered next time.
- The back link while adding is decided by a query parameter that a user can edit: the worst it can do is show a different
  back link or a form without the hidden field, never a different save, because the save does not read it except to say
  where to go next.
