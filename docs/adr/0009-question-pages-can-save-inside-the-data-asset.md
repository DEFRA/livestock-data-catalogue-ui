# 9. A question page can save inside the data asset, and be made for what its address names

- Status: accepted on 8 December 2026 (UI plan item U16)
- Date: 8 December 2026
- Jira: [LDATSPR-45](https://eaflood.atlassian.net/browse/LDATSPR-45)

## Context

[ADR 8](0008-question-pages-are-definitions.md) made every question page one definition, saved with `PATCH` on the data asset. U16 adds 9 pages about who is responsible. They ask questions in the same way as the pages of U15 (radios of every person, organisation or delivery group, dates, a yes or no) and follow the same rules (the revision check, what saving does to a published data asset, the "draft again" banner, a change someone else made first). The delivery group page is a plain question page, but the other 8 differ in 4 ways:

- they add or change something inside the data asset (an assignment, a custodian, a change of data owner), which has its own address and its own document, not a member of the data asset;
- some are about one assignment or one custodian, which the address names by its ID, so the words (the person's name, the role, the date it began) and the page's existence depend on the data asset;
- only a catalogue administrator may use them, which the API says in `meta.permissions.canAssignRoles`;
- the API gives some refusals with no member at fault (`LIST_FULL`, `DATA_OWNER_OVERLAP`, the 3 refusals of a deprecated data asset), so they can't be shown by pointer.

Writing each of the 8 as its own route would copy the rules of ADR 8 8 more times.

## Decision

A definition may say more, and `question-routes.js` still makes its routes:

- **`save(identifier)`** says where it saves: the method, the API path, the type of the document, the members it always sends (the governance role) and the schema of the answer. Without it a page changes the data asset, as before. The document is made from the same parts the kinds give.
- **`resolve({ data, included, params })`** makes the page for the data asset it is about: its heading, fields, button, messages and address, or "Page not found" (`Boom.notFound()`) when what the address names isn't there, has ended or was withdrawn. The definition still lists the fields (their names), because the form is checked before anything is read.
- **`isAdministratorOnly`** gives the routes `assignRolesOptions` (`requireAdministrator`, so a data steward sees "Page not found" on GET and POST before anything is read) and checks `meta.permissions.canAssignRoles`.
- **`hasSavedAnswers: false`** for a page that adds something: it has no saved answer to show or to name in a 412 message, and what the data asset has under the same name (the owning organisation, for a custodian) is not one.
- **`pageMessages`** gives words to codes that name no member, by code, with the field they are shown on and, where they name the person chosen, a function of the answers.
- **`changes`** on a field says which member of the data asset it changes, so the warning for a published data asset is right (an assignment is a change to `governanceAssignments`, which is material).
- **`isSaveNeeded(answers)`**: "No" to withdrawing sends nothing.
- **`beforeFields`**, **`submitText`** and 2 new kinds of question: choosing from every organisation or delivery group (with an optional "None"), and Yes or No.

Where a part of the address is an ID in the data asset (`{assignmentId}`), the route checks it as a UUID before anything else, and the registry (ADR 7) lists the page by that template; `linkToPage` takes the IDs.

## Consequences

Good:

- The pages about who is responsible are definitions of a few lines each, and the behaviour that must be the same (the revision, the warning, the banner, the 412) is still written once.
- A page that doesn't exist for what the address names is "Page not found" on GET and POST, by one rule.

Bad:

- A definition now has more members, and `resolve` makes a page from data, so a mistake in it is found by a test, not by the editor. The definitions test checks the members, the document types and the codes against the pinned contract, and the page tests cover every state.
- The question routes know 3 more ideas (where it saves, who may use it and a page made for its address). They are optional, so the 19 pages of U15 are unchanged.
