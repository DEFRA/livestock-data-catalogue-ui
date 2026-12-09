# 12. An action is a question page, and it ends on an outcome page the session says is true

- Status: accepted on 9 December 2026 (UI plan item U20)
- Date: 9 December 2026
- Jira: [LDATSPR-49](https://eaflood.atlassian.net/browse/LDATSPR-49)

## Context

U20 adds recording a review, deprecating, retiring and deleting a data asset (UI-PAGES.md sections 5.13 to 5.16). Each is a
page that asks for something (a date and some people, a replacement, a date, a yes or no), saves it with the revision the
page was opened at, and can fail in the ways every question page can: someone else changed the data asset first (412), it was
retired meanwhile, the API did not answer. [ADR 8](0008-question-pages-are-definitions.md) to
[ADR 11](0011-a-question-page-can-search-and-keep-its-answers.md) made all of that one definition. The actions differ from
a question in 6 ways:

- they are **not about a section**, so they return to the overview, not a section summary;
- they have **their own heading** even when they ask one question (the heading is "Retire [title]", the question is
  "When was the data deleted? (optional)");
- they **say their own warning**, so the words about what saving does to the catalogue (UD15) would only repeat it, and they
  have **the warning button** (retire and delete), because they can't be undone;
- they **end on a page of their own**, which must only be true if the action really happened (UD23, interim decision 11);
- **a user may open them only in some states**, which the API says in `meta.permissions` (`canDeprecate`, `canRetire` and
  `canDelete`), but a save is answered by the API, because the state may have changed since the page was opened;
- some **refusals need something read** to say what they say (the data asset's state now, the titles of the data assets
  that link to a draft), and delete answers **204 with no body**.

## Decision

The actions are question definitions, and `question-routes.js` still makes their routes. A definition may say more:

- **`hasOwnHeading`** makes a page with one question label it as one of several, under its own heading.
  **`hasNoSavingNotice`** leaves out the UD15 words. **`submitClasses`** gives the button its class (`govuk-button--warning`).
  **`intro`** is a warning, some paragraphs and a link (left out when its page isn't built) after the heading.
  **`searchAlternative`** is a second button, in a form of its own, for the one answer a page with a search can still take
  when the search found nothing (deprecating with no replacement). A page with no `section` goes back to the overview.
- **`requiredPermission`** (`canDeprecate`) makes the page "Page not found" when opened without the flag. **A POST is not
  checked**, so the API's answer (`INVALID_STATE_CHANGE`) is the refusal page, as for publishing (U19).
- **`goesTo({ identifier, answers, links })`** is the address a save leads to, before a step or the section summary, and it
  may be nothing (for "No"); **`afterSaved({ request, context, answers })`** is called after a save, to remember the outcome.
  A save with no body (204) is understood.
- **`refusals`** may be asynchronous and are given the client, so a refusal can read what it needs. They are all pages
  (status 409, no error summary), with a list and closing words where they need them (`refusal.njk`).
- **A choice whose radios are what the search found** says `isFoundBySearch`, so no list is read for it. The search of
  ADR 11 is now made by `createDataAssetSearch({ label, canChoose })`, so the replacement's search has its own label and
  does not offer a draft or retired data asset found by its identifier (`INVALID_REPLACEMENT`).

**The outcome pages show only what the session says happened** (`actions/outcome-state.js`). Saving an action keeps the
kind of action, the data asset's identifier and the time, and, for a deprecation, the replacement's title (public catalogue
data the search already showed). The page takes it once: a reload, the Back button, a typed or copied address, another
browser or 2 minutes (`shownForMilliseconds`, the same as the confirmation of publishing) goes to the overview, or to Your
data assets after a delete. Deleting leaves nothing to read, so the deleted page's address, `/manage/data-assets/deleted`,
holds no identifier, and the page makes no call to the API. The deprecated and retired pages also check the data asset's
state, so a confirmation is never for something that is not true.

**Recording a review starts empty.** It records a new review, so it shows none of the last: today for the date it was
reviewed (as tested in the prototype), nothing for the next review date and the reviewer, and "Nobody" chosen for the
approver, who is optional, so the page never needs "no answer" for radios. It is not material (Q41).

## Consequences

Good:

- The revision check, the 412 page, the retired refusal, "Page not found" for non-managers on GET and POST, the "draft again"
  banner and the log line are written once, and every action has them.
- A confirmation can't be shown for something that didn't happen, and the deleted page reads nothing.
- A new action is a definition, its refusals and an outcome page.

Bad:

- A definition has 9 more members, which are checked by the page tests and the unit tests of the view, not by the editor.
- **A save to a data asset that was retired meanwhile says "You cannot change [title]", not "It is now Retired"**,
  because the question page's check for a retired data asset comes first. The plan's wording for `INVALID_STATE_CHANGE`
  is for the other states.
- **The user's session holds a replacement's title** for up to 2 minutes. It is the title of a data asset the user could
  see, and is deleted when the page is shown, the session ends or another action replaces it.
- The reviewer is not filled in with the user's own person, because a signed-in user need not be a registered person.
