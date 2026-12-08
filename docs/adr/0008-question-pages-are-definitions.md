# 8. A question page is one definition, and one kind of question is one set of functions

- Status: accepted on 8 December 2026 (UI plan item U15)
- Date: 8 December 2026
- Jira: [LDATSPR-44](https://eaflood.atlassian.net/browse/LDATSPR-44)

## Context

U15 builds 19 question pages (UI-PAGES.md section 5.5): text, a character count, radios from a list, radios of registered people, checkboxes, keywords one on each line, dates in 3 boxes, and a number of months. Every one saves with `PATCH` and the revision check, says what saving will do to a published or deprecated data asset, returns to the section summary or to "Check before you publish", and can fail in the same ways (a field error from the API, a change someone else made first, a retired data asset). U16 to U18 and U20 will add pages with the same rules. Writing each page as its own route would repeat those rules 19 times, and a rule changed in one would be forgotten in another.

## Decision

- **A page is one definition** (`src/server/routes/manage/questions/definitions/`): its address, the section it returns to, its heading and its fields. A field has the `type` of question, the API's `member` it saves, its words (the label or question, the hint and the messages for each check and each API code) and what its type needs (a list, a limit, a width). `question-routes.js` makes the GET and the POST of every definition, so the rules above are written once, and a new page is a few lines.
- **A definition says each thing once** (`defineQuestion` in `question-helpers.js` works out the rest). A field's `id` is its `member`. It is required when it has a `REQUIRED` message and optional when it has none, so the words and the rule can't disagree. A choice names its `list` once, which is also the type of its records (`people` for the registered people, which are read to the end of their pages). The type says how it is drawn: keywords are a textarea, the review frequency is a small box, and text is a box unless it says `characterCount`. A test checks that nothing is written twice.
- **A kind of question is one set of functions** (`fields/`, listed in `field-kinds.js`): the shape of its form fields, how a saved answer fills the form, the Joi rule with the page's own messages, the document member to send, the GOV.UK component, how two answers are compared for a conflict, how a saved answer is named in the message, and the members the API names when it refuses an answer. The routes never ask which kind a field is, so a new kind (a number of bytes, an address) is one file.
- **The material change words are derived, not written.** A page's warning or inset comes from the members its fields save and the UI's copy of the material members (UD15), which a test compares with the pinned contract, so a page can't say the wrong thing.
- **A POST reads the data asset first.** It costs a call, and gives the title, the state and the permissions, so a retired data asset gets its refusal, a data asset the user doesn't manage is "Page not found", and every error page has what it needs. The revision sent as `If-Match` is the one in the form, never the one just read, so a change made between the page and the save is refused, not overwritten.
- **Tests check the definitions against the contract**: every member a field saves is a member the API accepts and none is one the service sets, every page is in the registry (ADR 7) and every built page has a definition.

## Consequences

Good:

- The behaviour that must be the same on every page (the revision check, the warning, the banner, the errors, the 412) is in one place, and tested through the pages.
- U16 to U18 and U20 can build on the same machinery: a page that changes something inside a data asset needs only its own fields, and the notice, the banner and the return address.

Bad:

- A definition is data that functions read, so a mistake in it (a wrong `member`) is found by a test, not by the editor. The definitions test and the page tests cover this.
- A page with a very different shape (a confirmation, a page of several steps) doesn't fit, and is written as its own route, as the create page was.
