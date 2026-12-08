# 4. Signing out is a POST with a CSRF token

- Status: accepted on 25 November 2026 (security review; UD22 in the UI plan). The design follows the interim decisions of 8 December 2026 on the designer's questions 1 and 2, for a designer to confirm when appointed
- Date: 8 December 2026
- Jira: [LDATSPR-34](https://eaflood.atlassian.net/browse/LDATSPR-34)

## Context

Signing out was a GET: `GET /auth/sign-out` ended the session. A GET must not change state. Any other site could sign a user out with a link, an image or a redirect, which is a nuisance, and which also lets another site end a user's Entra ID session (logout cross-site request forgery).

Signing in stays a GET, because it changes nothing until Entra ID answers.

## Decision

- `GET /auth/sign-out` shows a "Sign out" page with the sentence "You will need to sign in again to use the Livestock Data Catalogue." and a "Sign out" button, a GOV.UK Frontend `govukButton`, in a form that does a POST. It never changes state.
- `POST /auth/sign-out` signs the user out of this service and Entra ID, as the GET did, and redirects with a 303 to Entra ID's sign-out page, which returns the user to "You have signed out". It needs the CSRF token (`crumb`): without it the request is refused with a 403 and the user stays signed in. The form has no other field, so any other field is refused with a 400.
- The "Sign out" link in the service navigation goes to the GET page, so the navigation needs no custom styles or script, and the page works without JavaScript.
- The page is open to someone whose session has already ended, so they can still sign out of Entra ID. Nobody is sent to sign in just to sign out.
- The wording follows the GOV.UK pattern: the button is named for the action ("Sign out") and the page title is "Sign out", with "You have signed out" after.

## Consequences

Good:

- Another site can't sign a user out.
- The action is explicit, with a page that says what will happen (WCAG 3.3.4, error prevention for actions that end a session).
- It works without JavaScript, and needs no custom component.

Bad:

- Signing out takes 2 steps instead of 1.
- A user's own bookmark of `/auth/sign-out` opens the page and doesn't sign them out.

## Alternatives considered

- **Keep the GET and ask Entra ID to confirm.** Entra ID's own page asks, but only after this service has already ended its session.
- **A form button in the service navigation.** It would need custom styles, because the navigation component takes links only.

## Sources

- GOV.UK Design System, [Button](https://design-system.service.gov.uk/components/button/)
- RFC 9110, section 9.2.1: safe methods such as GET must not change state
- WCAG 2.2, [success criterion 3.3.4 Error Prevention](https://www.w3.org/TR/WCAG22/#error-prevention-legal-financial-data)
- UI plan: decision UD22 and the threat model's security review of 25 November 2026
