# 2. Sessions last 4 hours idle and 21 hours at most

- Status: accepted as an interim team decision on 7 December 2026 (UQ5 and UD12 in the UI plan), because the team has no product owner yet. The product owner and the security reviewer confirm when appointed
- Date: 8 December 2026
- Jira: [LDATSPR-34](https://eaflood.atlassian.net/browse/LDATSPR-34)

## Context

Staff sign in with Microsoft Entra ID. The service keeps each session on the server, in Redis, and gives the browser a cookie that holds only a random session ID. The template kept a session for 4 hours, renewed while the user was active, with no end to how long it could last. A session cookie or a stolen session ID would work for as long as someone kept using it (threat model T2).

The idle limit also needs a timeout warning that lets people stay signed in. WCAG 2.2.1 (Timing Adjustable, level A) says a time limit must be warned about and extendable, unless it is longer than 20 hours. Defra's Hapi rules say limits set for security aren't exempt.

## Decision

- **Idle limit: 4 hours** (`SESSION_COOKIE_TTL` and `SESSION_CACHE_TTL`), as before. A timeout warning that lets the user stay signed in is built in a later pull request, because this limit is under 20 hours ([ADR 0014](0014-timeout-warning.md), which also makes every valid request save the session again, so the idle limit counts from the user's last request in Redis too).
- **Absolute limit: 21 hours** (`SESSION_ABSOLUTE_TTL`), counted from sign-in, however active the user is. After it, the user must sign in again. 21 hours is the shortest limit that WCAG 2.2.1 doesn't ask to be extendable (more than 20 hours), which covers a working day and an evening.
- The session records when the user signed in (`signedInAt`). Each check of a session compares it with the limit and **fails closed**: a session with no usable sign-in time, or one at or past the limit, is dropped and the user is treated as signed out. Sessions saved before this change have no sign-in time, so those users sign in once more.
- **Redis never keeps a session past its end.** Each write sets a time-to-live of the idle limit or the time left before the absolute end, whichever is smaller.
- `SESSION_ABSOLUTE_TTL` must be a whole number of seconds above 0 (written in milliseconds) and at most 21 hours, so it can't be turned off or made longer. The service refuses to start with a longer time, naming the variable and not the value.
- There is **no warning before the 21-hour end**. This is accepted, because the OWASP Secure Coding Practices (session management 8, tell users before a session is ended) is a SHOULD.

## Consequences

Good:

- A stolen or forgotten session can't be used for more than 21 hours, and Redis holds no personal data or tokens past that.
- The limit is the same wherever the service runs, and the settings are documented in the README.

Bad:

- Someone working across the end of the 21 hours is signed out without warning, and any unsaved answer is lost. The sign-in returns them to the page they asked for.
- A user whose session ends has to go through Entra ID again, which may ask for multi-factor authentication.

## Alternatives considered

- **No absolute limit, as the template.** Active sessions never end, which breaks the threat model's T2.
- **8 or 12 hours.** Shorter, but it would need a way to extend the limit and a warning before it, to meet WCAG 2.2.1.
- **A limit in the cookie only.** The browser could keep the cookie; the server copy must end too.

## Sources

- WCAG 2.2, [success criterion 2.2.1 Timing Adjustable](https://www.w3.org/TR/WCAG22/#timing-adjustable)
- OWASP Secure Coding Practices, session management
- UI plan: decision UD12, question UQ5 and the threat model's T2
