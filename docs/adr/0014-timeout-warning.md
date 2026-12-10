# 14. The timeout warning is the service's own component, not HMRC's

- Status: accepted as an interim team decision on 9 December 2026 (UD12 in the UI plan, interim decisions 13 to 15 of 8 December 2026), for a designer, the security reviewer and Defra's exception process to confirm. **The Defra exception request below has not been approved yet.**
- Date: 9 December 2026
- Jira: [LDATSPR-53](https://eaflood.atlassian.net/browse/LDATSPR-53)

## Context

A session ends after 4 hours idle ([ADR 0002](0002-session-limits.md)). WCAG 2.2.1 (Timing Adjustable, level A) says a time limit of 20 hours or less must be warned about, with at least 20 seconds to respond, and the user must be able to extend it, at least 10 times. GOV.UK Frontend has no timeout component. HMRC publishes a [service timeout pattern](https://design.tax.service.gov.uk/hmrc-design-patterns/service-timeout/) and a component for it, the timeout dialog in `hmrc-frontend`.

The interim decisions of 8 December 2026 (questions 14 and 15) prefer a vetted, established component to custom code, with these rules:

1. The warning opens about 2 minutes before the limit.
2. It announces politely, and not every second.
3. "Stay signed in" is a POST with the CSRF token (`crumb`).
4. Escape runs "Stay signed in".
5. Focus returns to where it was.
6. With no JavaScript, the signed out page is the fallback.
7. Sign out is a POST with the CSRF token too (ADR 0004), and the page needs no inline script, because the content security policy has no `unsafe-inline`.

## Option A: the HMRC timeout dialog

Vetted on 9 December 2026 under Defra's dependency vetting rules. The newest version at least 7 days old is `hmrc-frontend` 7.48.0 (published 18 November 2026; 7.49.0 and 7.50.0 came out on 7 December 2026). It was downloaded with `npm pack` and its source read, and it was **not installed**.

| Check            | Result                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Licence          | Apache-2.0                                                                                                               |
| Maintainers      | 3 HMRC accounts on npm; 26 contributors on GitHub                                                                        |
| Last release     | 7 December 2026, about weekly                                                                                            |
| Weekly downloads | 14,302 (1 to 7 December 2026)                                                                                            |
| Advisories       | None in the GitHub Advisory Database                                                                                     |
| Install scripts  | None (`scripts` is empty)                                                                                                |
| Dependencies     | `govuk-frontend` `^6.6.0` (matches this service's 6.6.0) and `accessible-autocomplete` `^3.0.2` (not used by the dialog) |

The package passes the vetting. Its behaviour does not meet the rules:

| Rule                                      | What the 7.48.0 source does                                                                                                                                                                                                     | Meets? |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Opens before the limit                    | Opens `timeout - countdown` seconds after load; the times come from `data-` attributes on a `<meta>` tag                                                                                                                        | Yes    |
| Announces politely                        | A visually hidden paragraph with `aria-live="assertive"`, which interrupts the screen reader                                                                                                                                    | **No** |
| "Stay signed in" is a POST with the crumb | `utils.ajaxGet(keepAliveUrl)`: an XHR `GET` with no body and no token. Nothing in the options changes the method or adds a token. A GET that changes state would break the rule that a GET never does (RFC 9110, section 9.2.1) | **No** |
| Sign out is a POST form                   | An `<a href>` that goes to `signOutUrl` with a GET                                                                                                                                                                              | **No** |
| Escape runs "Stay signed in"              | `keyCode === 27` (deprecated) runs the same function as the button                                                                                                                                                              | Yes    |
| Focus returns to where it was             | Remembers `document.activeElement`, focuses the dialog, keeps focus in it, restores it on close                                                                                                                                 | Yes    |
| No inline script                          | Yes: the dialog is built by script from the `<meta>` tag's attributes                                                                                                                                                           | Yes    |
| Handles failure                           | The countdown restarts after the keep-alive request whatever the answer, so a failed request looks like success, and the session then ends without warning                                                                      | **No** |

Three rules are not met and can't be set by an option. Using it would mean forking or patching it, which loses the reason for choosing a maintained component.

## Option B: an `app-timeout-warning` component, with no new dependency

Built from GOV.UK Frontend's styles, GOV.UK Frontend's `ConfigurableComponent` class and the native `<dialog>` element, and following HMRC's pattern.

## Decision

Build **Option B**: no new package.

- The layout adds a closed `<dialog>` to every page for a signed-in user, with `data-module="app-timeout-warning"` and the times in `data-` attributes read from configuration: the idle limit (the shorter of `SESSION_COOKIE_TTL` and `SESSION_CACHE_TTL`) and `SESSION_WARNING_SECONDS` (default 120, at least 20, shorter than the idle limit). A page for someone who isn't signed in has none. A closed `<dialog>` isn't shown, so with no JavaScript nothing changes.
- The script (`src/client/javascripts/components/timeout-warning.js`, started by `createAll`) counts from when the page loads, because loading a page is activity that starts the idle time again, and opens the dialog with `showModal()`: focus moves into it, the page behind is inert, Tab stays in it, and the browser returns focus to where it was when it closes.
- The dialog says "For your security, we will sign you out in 2 minutes." The visible time changes each minute, then each second in the last minute. A separate, visually hidden `role="status"` (polite) message changes only at 2 minutes, 1 minute, 30 seconds and 10 seconds, so a screen reader isn't interrupted every second.
- "Stay signed in" is a `govukButton` in a POST form with the crumb. The script sends it with `fetch` to `POST /auth/stay-signed-in`. Escape does the same. On 204 the dialog closes and the idle time starts again. On 401 (the session has ended) the script goes to `/auth/timed-out`. On any other failure the dialog stays open and says "We could not keep you signed in. Try again, or sign out." so a failure is never mistaken for success.
- "Sign out" is a secondary `govukButton` in a POST form with the crumb to `POST /auth/sign-out` (ADR 0004).
- When the countdown ends the script goes to `/auth/timed-out`. It sends no form data.
- Another tab of the same browser that is used tells the others (a `BroadcastChannel`, with messages of a type and the time sent, ignored when more than 5 seconds old), so a tab left open doesn't warn or sign the user out of a session that is still alive. A tab that is signed out, by the time running out or by the user choosing to, tells the others, which go to the signed out page.
- **The server renews the session after each accepted request, at most once a minute.** Until now the cookie's idle time restarted on every request (`keepAlive`), but the copy in Redis was saved only at sign-in and when the access token was refreshed, so the idle limit didn't count from the last request and the page couldn't know when the session would end. Now an `onPreHandler` extension (`plugins/session-renewal.js`) saves the session again, for the idle limit or the time left before the absolute end, whichever is shorter. It runs after the CSRF token, the capability check and the validation of the address and form, so a refused request never keeps a session alive. The session records when it was last saved (`renewedAt`) and is saved again only a minute later, to spare Redis a write for each page and each asset's page. A token refresh is saved when the session is checked, and fails closed. Just before the write the session is read again, and it is written only if it is still there, so a request that was still running when the user signed out can't bring the session back. `POST /auth/stay-signed-in` saves the session at once (not once a minute): it answers 204 when it did, and 401 when the session had gone.
- A POST that arrives with no valid session shows `/auth/timed-out`'s page with "We did not save your answer." (status 401, nothing sent to the API), and its "Sign in" button returns to the form's address.
- The 21-hour absolute limit still applies, with no warning before it (ADR 0002): a page for a user whose absolute end comes before their idle end has no warning, because "Stay signed in" could not extend the session. A user who stays signed in near it is signed out at the absolute end.
- The page counts the idle time from when its request was made (the browser's navigation timing, or a little before now), less a minute, because the session is saved at most once a minute, so the warning is never later than the end.

## Request for a Defra exception

**For the team to raise with Defra's design and standards contacts. Not yet approved.**

- **What:** a service-owned timeout warning dialog, `app-timeout-warning`, that isn't in the GOV.UK Design System.
- **Why:** WCAG 2.2.1 requires a warning and a way to extend a 4-hour idle limit, and GOV.UK Frontend has no component for it. The limit can't be longer than 20 hours without a warning, and Defra's Hapi rules say limits set for security aren't exempt.
- **What it uses:** GOV.UK Frontend's buttons, typography, spacing and colours, and the browser's native `<dialog>`, following HMRC's published service timeout pattern. No custom colours, no framework, and no new dependency.
- **Why not HMRC's component:** the evidence above.
- **Evidence still needed:** testing with a keyboard and screen readers (the manual checks in the README), and a designer's review.

## Consequences

Good:

- Meets WCAG 2.2.1 for the idle limit, and every rule in the interim decisions, with no new dependency to maintain.
- Stay signed in and Sign out are POSTs with the CSRF token.
- The idle limit now counts from the user's last request on the server too, as the cookie's did.

Bad:

- The service owns a component that isn't in the GOV.UK Design System, so it needs the exception above and manual checks with assistive technology that can't be automated.
- Each accepted request can write the session to Redis, at most once a minute for each session, plus one read just before the write. A race remains: a request that has read the session just before another request ends it (the user signs out in another tab, or the absolute limit passes) can still write it back, if the end falls in the few milliseconds between that read and the write. The cookie is gone for a user who signed out, so only someone who kept a copy of the cookie could use the session, and only until its idle limit ends, never past the absolute limit. Two requests at the same moment can also save the same session twice; the second saves what it has just read, so only a token that was refreshed in that gap can be lost, and the next request that needs it refreshes it again.
- Because the session is saved at most once a minute, it may have been saved up to a minute before the page's request, so the page counts the idle time a minute short (the warning may come up to a minute early, never late).
- A user whose browser has no `<dialog>` support, or has JavaScript turned off, gets no warning. The limits still apply and the signed out page explains what happened. The accessibility statement says so.

## Alternatives considered

- **HMRC's timeout dialog, with a changed endpoint that accepts a GET.** A GET that changes state, so another site could keep a session alive with an image. Rejected.
- **Patch or fork HMRC's component.** Loses the benefit of a maintained package.
- **Warn only, with no way to extend it.** Fails WCAG 2.2.1.
- **A longer idle limit, above 20 hours.** Rejected by [ADR 0002](0002-session-limits.md) and the threat model.

## Sources

- WCAG 2.2, [success criterion 2.2.1 Timing Adjustable](https://www.w3.org/TR/WCAG22/#timing-adjustable)
- HMRC design patterns, [service timeout](https://design.tax.service.gov.uk/hmrc-design-patterns/service-timeout/), and `hmrc-frontend` 7.48.0 on npm (source in `hmrc/components/timeout-dialog`)
- MDN, [the dialog element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog)
- RFC 9110, section 9.2.1: safe methods such as GET must not change state
- UI plan: decision UD12, section 7.1 of the pages plan and the interim decisions of 8 December 2026
