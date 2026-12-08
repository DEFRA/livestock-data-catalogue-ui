# 3. A user can be signed in on several browsers at once

- Status: accepted on 25 November 2026 (security review; UD21 in the UI plan)
- Date: 8 December 2026
- Jira: [LDATSPR-34](https://eaflood.atlassian.net/browse/LDATSPR-34)

## Context

The OWASP Secure Coding Practices (session management 11) say to limit a user to one session at a time, or to tell them about others. Each session in this service is separate, with its own server-side record and cookie. A user may be signed in on a laptop and a phone, or in two browsers.

The catalogue is a staff service behind Microsoft Entra ID, with "Assignment required" turned on, and every session ends at the absolute limit ([ADR 0002](./0002-session-limits.md)).

## Decision

- A user can be signed in on several browsers or devices at once, each with its own session. There is no limit on the number in Phase 1.
- Signing out ends that session and the user's Entra ID session. Other sessions end at their own idle or absolute limit. A test proves signing out ends only that one session.
- This is recorded as a **deviation from OWASP Secure Coding Practices, session management 11**.
- Revisit it at the IT Health Check, or if the security operations centre asks for it.

## Consequences

Good:

- Staff can work on more than one device without being signed out by themselves.
- No new state to keep in Redis, such as an index of a user's sessions.

Bad:

- A user who suspects their account is in use elsewhere can't end all sessions from the service. They have to ask for Entra ID to revoke them. Each session still ends within 21 hours.
- The service doesn't warn a user about other sessions.

## Alternatives considered

- **One session per user.** It would need a record of each user's session in Redis and a rule for the older session, and it signs people out when they open a second browser.
- **Show the user their other sessions.** More to build and no agreed need in Phase 1.

## Sources

- OWASP Secure Coding Practices, session management
- UI plan: decision UD21 and the threat model's security review of 25 November 2026
