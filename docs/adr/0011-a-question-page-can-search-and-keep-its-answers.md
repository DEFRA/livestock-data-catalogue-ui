# 11. A question page can search, keep its answers for the next page, and send a user back to start

- Status: accepted on 8 December 2026 (UI plan item U18)
- Date: 8 December 2026
- Jira: [LDATSPR-47](https://eaflood.atlassian.net/browse/LDATSPR-47)

## Context

[ADR 8](0008-question-pages-are-definitions.md), [ADR 9](0009-question-pages-can-save-inside-the-data-asset.md) and
[ADR 10](0010-a-question-page-can-be-a-step-of-several.md) made every question page one definition that can save inside
the data asset, be a step of several, and create, change or remove a record. U18 adds the pages about the information
asset and about related resources (UI-PAGES.md sections 5.8 and 5.9). Most of them are definitions as before (choosing
an information asset, adding one, removing a related resource, asking for a web address). Three things are new:

- **A page that finds what its radios offer with a search.** A live catalogue has too many data assets for radios of
  every one (UD14), so "Which data asset is it?" has a search box, and only when the search finds something, radios of at
  most 10 results. The search is a `GET` form on the same address, so the words are in the address, which the request log
  never records. The form that saves must check the answer against what the search offered, so it must run the same
  search.
- **A page that saves nothing, and keeps its answers for a later page.** "Add a related resource" asks how it is related
  and whether it is in the catalogue, then leads to one of 2 pages that save the relationship. The plan keeps the answers
  in the server-side session, not in an address, until it is saved.
- **A page for a user who has nothing kept.** The pages after the first make no sense for a user whose session ended (they
  sign in again and are sent back to the page they asked for), or who typed the address. They go back to the first page
  instead of showing "Page not found".

Writing these as routes of their own would copy the revision check, the warning, the "draft again" banner, the 412 page
and every error of ADR 8 to 10 again.

## Decision

A definition may say more, and `question-routes.js` still makes its routes:

- **`search`** (`{ fieldId, query, load }`) runs a search for the page. `load({ client, request, identifier })` gives the
  `choices` of the radios `fieldId` names, and a `view` (the search box's words, error, label and hint, the message after
  it, and whether the form that saves is hidden because there is nothing to choose from). `question-context.js` runs it
  for every GET and POST, so what the answer is checked against is what the user saw, and a page that is drawn again after
  an error has the results again. `query` is what the address may hold besides `return` and `adding` (the words). The
  form that saves posts to the same address with the same words, which are in the address, so they are never logged;
  `form.njk` draws the search first, then what it found, then the form, only when there is something to choose from.
  `searchErrorsOf` puts a search the user made wrongly (no words, more than 100 characters) in the error summary, with
  status 400, as the search page does.
- **A new kind of question, `searched`** (`fields/searched-field.js`): radios like a choice, whose choices are what the
  search found, and whose answer is the text of an attribute (a data asset's identifier), not a link to a record. It is
  not read with the lists.
- **`keep(request, answers)`** is called with the checked answers before the page decides whether to save, so a page that
  saves nothing (`isSaveNeeded` is false) can keep them. **`keptAnswers`**, which `resolve` gives, is what such a page shows
  when it is opened again, because a page with no saved answers has none to show. **`forget(request)`** is called after a
  save, so a kept answer is not used twice. What is kept is in `related-resources/related-state.js`: strings only, for one
  data asset only.
- **`startAgainAt`**, which `resolve` gives, says the user has to start again at an earlier page. A GET and a POST of such a
  page, once the user is known to manage the data asset (so it says nothing to anyone who may not), go to that page with a
  303, and nothing is read for the page.
- **A related resource outside the catalogue must be `https`** (BQ20): the `address` kind has a third kind, `https`, with
  the API's own pattern (a test compares it with the contract's).

The 2 calls of adding an information asset (it has no revision, then the data asset is linked to it with the revision) are
the same as adding a data service in ADR 10, so they are one helper, `questions/link-after-adding.js`, with the error for
"it was added and not linked" (a change someone else made between the 2 calls, 412), which each page gives its own code and
its own page.

## Consequences

Good:

- The pages are mostly data: the first page of adding a related resource is 2 fields, a button and a step. The behaviour
  that must be the same (the revision, the warning, the "draft again" banner, the 412, the retired refusal) is written once.
- The search is not tied to related resources: U20's search for a replacement (UI-PAGES.md section 5.14) is a definition
  that gives its own `search`, with the same words and states.
- The search words are never in a log: they are in the address of a GET and of the POST that follows it, and the request
  log keeps the path only. A test fails if a word appears in any log entry.

Bad:

- A definition has 4 more members (`search`, `keep`, `forget`, `startAgainAt`) and `keptAnswers`, which are functions, so a
  mistake is found by a test, not by the editor. The definitions test and the page tests cover them.
- **The search is run again on every POST** (1 or 2 calls to the API), so the answer is checked against what it finds now.
  A data asset published between the 2 requests can't be chosen, and the user sees "Select the data asset" with the new
  results.
- **The total can be 1 out.** The API can't leave the data asset itself out of a search, so the UI asks for 11 and drops it.
  If it is beyond the first 11, "Showing the first 10 of N matches" counts it. It never shows the data asset itself.
- **Only the data assets the API's search lists are found by words**: published and deprecated ones, as for every catalogue
  user. A draft the user manages is found only by its identifier, which the API answers for a data asset they can see.
