# 6. The user's capabilities come from the API, kept in their session for 5 minutes

- Status: agreed on 25 November 2026 (UD4 in the UI plan; UQ1 and the threat model's SQ1), built in U7
- Date: 8 December 2026
- Jira: [LDATSPR-36](https://eaflood.atlassian.net/browse/LDATSPR-36)

## Context

The navigation, and the create and administration pages, depend on what the signed-in user's catalogue roles allow. The roles are app roles in the backend API's App Registration. The access token the UI holds is for the backend, and Microsoft says a client should treat it as opaque, so the UI shouldn't read the roles from it. The ID token doesn't carry them either, because the UI and the API have separate App Registrations (BD13).

## Decision

- **The backend says who the user is.** The UI calls `GET /v1/me` with the user's own access token. The answer holds the user's Entra Object ID, their catalogue roles (`CatalogueUser`, `DataSteward` and `Administrator`; the reserved `DataOwner` role gives nothing in Phase 1) and their registered person, or `null`.
- **What each role shows.** "Your data assets" for `DataSteward` or `Administrator`, "Create a data asset" for `DataSteward`, and "Manage the catalogue" for `Administrator`. Someone with both roles gets both sets. The reserved `DataOwner` role and any role the UI doesn't know give nothing.
- **Kept in the user's session.** The roles and the registered person are kept in the user's server-side session (the yar session store, in Redis in production) for 5 minutes (`USER_PERMISSIONS_CACHE_SECONDS`), with the user's ID and the time they expire. The UI uses the answer only for the user whose ID it holds, and only until it expires. A role taken away shows in the navigation after at most this long, and the API checks every request again either way ([ADR 0005](0005-the-ui-decides-no-permission.md)). Nothing else about the user is kept with it: no name, email address or token. The session store is emptied when the user signs in or out.
- **Read before the page.** A plugin reads it before each page's handler for a signed-in user, so the layout can build the navigation, and so most pages make no call. It skips the sign-in and sign-out routes and the assets, so signing out never needs the backend.
- **A user with no catalogue role.** If `GET /v1/me` answers 403, which assignment in Entra ID should prevent, the UI shows "Sorry, there is a problem with the service" with status 403 and logs a security event. The refusal is kept in the session for 60 seconds, so the user's next requests make no call and log nothing, and the security event is logged once for each 60 seconds, not once for each request. A role given in Entra ID shows after at most that long. A page that is open to everyone, such as the footer pages, opens as usual with only "Sign out" in the navigation when the roles can't be read for any reason, and sends nobody to sign in.
- **Links appear when their pages exist.** Each link in the navigation has a flag that says its page is built, and a rule that says who sees it. A link whose page isn't built is never shown, and a test fails if a link that is marked built isn't a route, so the navigation never links to "Page not found". The pull request that builds a page marks its link built.

## Consequences

Good:

- The UI has no copy of the role rules, and doesn't read tokens it shouldn't.
- Most pages make no extra call, so the backend isn't asked for the same answer on every page.
- A user with both roles sees both sets of links without a special case.

Bad:

- The first page after 5 minutes waits for one more call, and an outage of the backend shows the problem page on every page, because the navigation can't be built.
- A role taken away still shows its links for up to 5 minutes (the API refuses what they lead to).
- The roles are kept in the session store as well as in Entra ID, which is a small amount of personal data (a role is a fact about a person) held for at most 5 minutes after it is read.

## Alternatives considered

- **Read `roles` from the access token in the UI.** Microsoft says clients should treat it as opaque, and the UI would be deciding from a second copy of the rule. Rejected.
- **Ask on every page.** Simplest, but one call for every page view. Rejected.
- **Keep the answer in the instance's memory.** It isn't shared between instances, so a user would see different navigation on different instances. Rejected: it is per-user state, which belongs in the session store.

## Sources

- UI plan: decisions UD4, UD2 and UD3, and UI-PAGES.md section 2
- Microsoft, [access tokens are opaque to clients](https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens)
- The backend's OpenAPI document, `GET /v1/me` (pinned in `contracts/backend/`)
