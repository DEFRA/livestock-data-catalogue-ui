# 13. The change history shows what the API sends, and reads it only for a manager

- Status: accepted on 9 December 2026 (UI plan item U21)
- Date: 9 December 2026
- Jira: [LDATSPR-50](https://eaflood.atlassian.net/browse/LDATSPR-50)

## Context

Managers need to see what changed, who changed it and when (CAT-NFR-025, UI-PAGES.md section 5.17). The API's
`GET /v1/data-assets/{identifier}/changes` gives a page of the history, newest first: for each entry the time, the role,
the person's name (read from Microsoft Entra ID when the history is sent, never stored, or `null` with a directory
status), the kind of change, each changed member with its old and new values and each changed list item. It also takes
`If-None-Match` and answers 304 when the data asset has not changed.

## Decision

- **The page is a table with 3 columns, newest first, as the API sends it** (`history/`). The UI does not sort, and does not
  count: it asks for the page the user opens (`page[number]`, 10 to a page) and shows the pages the API says there are, as
  the other lists do (`list-pages.js`).
- **The words are made from what the API sends** (`change-words.js`). The API already turns codes and IDs into names (A9),
  so the UI writes sentences: "[Member] changed from [old] to [new]", "[Member] set to [new]", "[Member] removed (it was
  [old])", "[Item noun] [name] added, removed, changed or withdrawn", and, for a changed item, a line for each changed
  member. An action says what it was first ("Published", "Deprecated"). A member that has no words of its own is the
  member's name in words (`updateFrequency` is "Update frequency"), and a code is said from the code (`DATA_STEWARD` is
  "data steward"), so **a member, a role or a kind of change the backend adds later reads, and never breaks the page.** The
  response check (`change-history-schema.js`) therefore checks the shape of a code, not a list of codes. Each old and new
  value is cut to 100 characters with "…" (UI-PAGES.md section 5.17), and a date is written as "31 March 2027".
- **The time is in London, in GOV.UK style** (`format-date-time.js`): "25 November 2026, 10:38am", "5pm", "midday" and
  "midnight", whatever the container's time zone is.
- **"Made by" is "[name], [role]"** ("Example Steward, data steward"). When the directory could not give a name, the words
  say why ("Name not available", "No longer in Microsoft Entra ID") and the role is still given. A change the service
  made itself (the role `SYSTEM`, directory status `notApplicable`, no name) says "Livestock Data Catalogue (added
  automatically)", because there is no person to name.
- **Access is checked before the history is read.** The data asset is read first, and `canManage` is checked, so the
  history, which holds people's names, is never asked for on behalf of someone who doesn't manage the data asset. It is
  "Page not found" for anyone else, and for a data asset the API refuses or doesn't know. A catalogue user is refused before
  any call. The history is a read: a POST to its address is "Page not found".
- **The UI does not use `If-None-Match`.** The plan says to send it "when the page refreshes", but the UI keeps no copy of a
  history between requests (every page has `Cache-Control: no-store`, and a copy of names in the session would be one more
  place that holds them), so it has nothing to compare with. The API supports it, and a 304 would add a cache of people's
  names to the service.
- **The table's cells break long words anywhere** (`app-break-anywhere`, as the other tables do): measured at 320 px with
  names, values and addresses of 70 letters with no break, the page was 1,383 px wide with the GOV.UK utility
  `govuk-!-text-break-word` on each cell, and 320 px with `app-break-anywhere`.
- **The privacy notice says it**: the history shows people's names in a place no page showed them, so the notice has a
  section about the people who change a data asset (what is shown, where it comes from, who can see it, and that the
  service keeps no copy).

## Consequences

Good:

- A change the backend adds (a member, a kind of item, a role) shows without a UI change.
- The history can't be read by, or shown to, someone who doesn't manage the data asset, and no name is kept or logged.

Bad:

- The sentences are made from names the API gives, so an odd name reads oddly ("Keyword Cattle added"). The wording is for
  the designer (UQ8).
- Without `If-None-Match`, every visit to the page makes the API read people's names from Microsoft Entra ID again.
