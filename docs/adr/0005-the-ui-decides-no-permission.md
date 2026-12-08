# 5. The UI decides no permission and no business rule

- Status: proposed in the UI plan (UD2), built in U7. For the team to agree
- Date: 8 December 2026
- Jira: [LDATSPR-36](https://eaflood.atlassian.net/browse/LDATSPR-36)

## Context

The catalogue's rules (who may see, change, publish or delete a data asset, which changes send a published data asset back to Draft, which codes are valid) already live in the backend, which checks every request and every object. If the UI kept its own copy of a rule it would have to be kept in step by hand, and a mistake in it would be a security problem: a page that offers an action the API refuses is a nuisance, but a page that skips a check the API relies on is a hole.

The prototype decided some of these things in its own code. The UI is a different product: it never holds data and never makes a decision the API can make.

## Decision

- **The API decides.** The UI never works out whether a user may do something. It shows or hides actions from what the API says: each data asset's `meta.permissions` (`canManage`, `canAssignRoles`, `canPublish`, `canDeprecate`, `canRetire` and `canDelete`) and the user's capabilities from `GET /v1/me` ([ADR 0006](0006-user-capabilities-from-the-api.md)).
- **Hiding is for usability only.** The API checks every request again, whatever the UI showed. A test never relies on the UI to keep someone out.
- **The UI decides by the API's error code, never by the status alone.** One table maps every code to what the user sees (`src/server/common/helpers/catalogue-api/errors.js`). A test fails when the pinned copy of the backend's OpenAPI document has a code the table doesn't have, so a new rule in the backend can't reach a user unplanned.
- **A page that refuses a user is "Page not found".** When the API answers `FORBIDDEN` or `NOT_FOUND` the user sees "Page not found" with status 404, for a GET and a POST. Nothing says the data asset exists. A 403 is logged at `warn` as a security event. The GOV.UK validation pattern says never to use a validation message for permission.
- **Codes the UI should never cause** (such as `UNKNOWN_MEMBER` or `READ_ONLY`) show "Sorry, there is a problem with the service" and are logged at `error`, as defects in the UI.
- **The UI keeps a copy of only what it must say.** The list of material members, which only decides the wording of a warning, is the one exception, and the API's `meta.returnedToDraft` says what happened (UD15, built later).
- **The client sends only the user's own token** and refuses to call without one, so the API can make its own decision about each user.

## Consequences

Good:

- One place decides each rule, so the UI and the backend can't disagree about it.
- A change to a rule is a change to the backend only.
- A missing or wrong check in the UI can't give anyone access they shouldn't have.

Bad:

- A page can offer an action that the API then refuses, for example when someone else changed the data asset first. The user sees a page that explains it, not a silent failure.
- The UI needs the API to be up to show even the navigation, so a backend outage shows the problem page.
- Every error the backend can send needs a decision in the table, which is more work than a general message.

## Alternatives considered

- **Decide in the UI from the roles in the access token.** Microsoft says clients should treat an access token as opaque, and the roles would be a second copy of the backend's rules. Rejected.
- **Show every action and let the API refuse.** Users would be offered actions that never work. Rejected for usability, but it is what happens to someone whose permissions change while a page is open.

## Sources

- UI plan: decisions UD2, UD7 and UD15, and UI-PAGES.md sections 2 and 3
- GOV.UK Design System, [validation pattern](https://design-system.service.gov.uk/patterns/validation/)
- OWASP Secure Coding Practices, access control
