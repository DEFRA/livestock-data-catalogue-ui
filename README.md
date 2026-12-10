# livestock-data-catalogue-ui

[![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_livestock-data-catalogue-ui&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=DEFRA_livestock-data-catalogue-ui)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_livestock-data-catalogue-ui&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=DEFRA_livestock-data-catalogue-ui)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_livestock-data-catalogue-ui&metric=coverage)](https://sonarcloud.io/summary/new_code?id=DEFRA_livestock-data-catalogue-ui)

Core delivery platform Node.js Frontend Template.

- [Requirements](#requirements)
  - [Node.js](#nodejs)
- [Server-side Caching](#server-side-caching)
- [Redis](#redis)
- [Proxy](#proxy)
- [Authentication](#authentication)
  - [How sign-in works](#how-sign-in-works)
  - [Routes that do not need sign-in](#routes-that-do-not-need-sign-in)
  - [Environment variables](#environment-variables)
  - [CDP configuration](#cdp-configuration)
  - [App Registration settings](#app-registration-settings)
  - [Signing in locally](#signing-in-locally)
  - [Personal data](#personal-data)
- [Branding and page layout](#branding-and-page-layout)
- [The catalogue API](#the-catalogue-api)
  - [Calling the API from a page](#calling-the-api-from-a-page)
  - [When an API call fails](#when-an-api-call-fails)
  - [Lists and reference data](#lists-and-reference-data)
  - [The navigation and the user's capabilities](#the-navigation-and-the-users-capabilities)
  - [The pinned contract and testing](#the-pinned-contract-and-testing)
  - [Running against a local backend](#running-against-a-local-backend)
- [Support pages](#support-pages)
- [Catalogue pages](#catalogue-pages)
  - [Search](#search)
  - [Data asset](#data-asset)
  - [Testing the catalogue pages](#testing-the-catalogue-pages)
- [Local Development](#local-development)
  - [Setup](#setup)
  - [Development](#development)
  - [Production](#production)
  - [Npm scripts](#npm-scripts)
  - [Update dependencies](#update-dependencies)
  - [Formatting](#formatting)
    - [Windows prettier issue](#windows-prettier-issue)
- [Docker](#docker)
  - [Development image](#development-image)
  - [Production image](#production-image)
  - [Docker Compose](#docker-compose)
  - [Dependabot](#dependabot)
  - [SonarCloud](#sonarcloud)
- [Licence](#licence)
  - [About the licence](#about-the-licence)

## Requirements

### Node.js

Please install Node Version Manager [nvm](https://github.com/creationix/nvm)

To use the correct version of Node.js for this application, via nvm:

```bash
cd livestock-data-catalogue-ui
nvm use
```

## Server-side Caching

We use Catbox for server-side caching. By default the service will use CatboxRedis when deployed and CatboxMemory for
local development.
You can override the default behaviour by setting the `SESSION_CACHE_ENGINE` environment variable to either `redis` or
`memory`.

Please note: CatboxMemory (`memory`) is _not_ suitable for production use! The cache will not be shared between each
instance of the service and it will not persist between restarts.

## Redis

Redis is an in-memory key-value store. Every instance of a service has access to the same Redis key-value store similar
to how services might have a database (or MongoDB). All frontend services are given access to a namespaced prefixed that
matches the service name. e.g. `my-service` will have access to everything in Redis that is prefixed with `my-service`.

If your service does not require a session cache to be shared between instances or if you don't require Redis, you can
disable setting `SESSION_CACHE_ENGINE=false` or changing the default value in `src/config/index.js`.

## Proxy

We are using forward-proxy which is set up by default. Services are automatically configured with the proxy environment variables when deployed.

Node.js 24 uses these variables to route outbound HTTP(S) requests through the proxy:

NODE_USE_ENV_PROXY=1
HTTPS_PROXY=...
NO_PROXY=...

No additional proxy configuration is required in the service. The catalogue API client (see
[The catalogue API](#the-catalogue-api)) uses Node's `fetch` and follows these variables too, so it has no proxy code or
proxy setting of its own. Who sets them, and whether the backend's CDP address is on `NO_PROXY`, is question UQ7 on
[LDATSPR-26](https://eaflood.atlassian.net/browse/LDATSPR-26): confirm it on the first deployment to `dev`.

## Authentication

Every page needs staff to sign in with their Microsoft Entra ID (Defra) account, following the
[Defra Entra guide (9.8)](https://defra.github.io/software-development-standards/guides/entra/). Ticket:
[LDATSPR-8](https://eaflood.atlassian.net/browse/LDATSPR-8).

The service uses CDP's [`@defra/hapi-auth-oidc`](https://github.com/DEFRA/cdp-libraries/tree/main/packages/hapi-auth-oidc)
for the sign-in flow and [`@hapi/cookie`](https://hapi.dev/module/cookie/) for the signed-in session, following
[CDP's guide](https://github.com/DEFRA/cdp-documentation/blob/main/how-to/federated-credentials/node-integration.md).
There is no client secret: the service proves who it is to Entra ID with a short-lived AWS STS web identity token
(a federated credential).

### How sign-in works

1. A user who is not signed in asks for a page, for example `/`. They are sent to
   `/auth/sign-in?next=%2F`.
2. `/auth/sign-in` keeps the return path, if it is a path on this service, in its own segment of the session cache for
   10 minutes (`SIGN_IN_STATE_TTL`), because anyone can start sign in without an account. The session store (yar)
   holds only a random reference to it. The sign-in state cookie (`hapi-auth-oidc`) also lasts 10 minutes. Then it
   sends the user to Entra ID. The request uses the authorisation code flow with PKCE and asks for these scopes:
   `api://<ENTRA_API_CLIENT_ID>/<ENTRA_API_SCOPE> openid profile email offline_access user.read`. The API scope is the
   one the backend API's own App Registration exposes, so it is built from `ENTRA_API_CLIENT_ID`, not `ENTRA_CLIENT_ID`.
   It comes first, so the access token is for the backend API. `offline_access` gets a refresh token.
3. Entra ID sends the user back to `/auth/callback`. When deployed this is a form POST (`form_post`). The service checks
   the state and PKCE values, exchanges the code for tokens and creates a session under a new random ID. The user's
   details and tokens are stored server-side in Redis, and the browser gets a cookie holding only the session ID.
4. The browser doesn't send `SameSite=Lax` cookies with Entra ID's cross-site POST, so the callback redirects (303) to
   `/auth/signed-in`. That route reads the return path once (if it is still there), starts a new session store (to
   prevent session fixation) and sends the user to the page they asked for, or to `/` if the 10 minutes have passed.
5. On each request the session is looked up in Redis. If the access token is close to expiry it is refreshed. If the
   refresh fails, or the refreshed token can't be saved, the session is deleted and the user has to sign in again. A
   request that is accepted (its CSRF token, capability, address and form all passed) saves the session again, at
   most once a minute (`renewedAt`), so the idle limit counts from the user's last accepted request, as the cookie's
   does; a refused request never does. If that save fails the user stays signed in and a warning is logged. A session
   also ends 21 hours after
   sign-in (`SESSION_ABSOLUTE_TTL`), however active the user is. The session records when the user signed in, and one
   with no usable sign-in time is ended too (it fails closed). Redis keeps a session for the idle limit or the time left
   before the absolute end, whichever is shorter, so it never keeps one past its end ([ADR 0002](docs/adr/0002-session-limits.md)).
   `POST /auth/stay-signed-in` (with the CSRF token) is what the timeout warning's "Stay signed in" button calls: it
   saves the session at once, not once a minute, and answers 204, or 401 when the session has gone, or 503 when it can't
   be saved. It can be done as often as the user likes until the absolute end ([ADR 0014](docs/adr/0014-timeout-warning.md)).
6. The "Sign out" link in the service navigation opens `GET /auth/sign-out`, a page with a "Sign out" button in a form.
   A GET never signs anyone out. The button does `POST /auth/sign-out` with the CSRF token (`crumb`), which deletes the
   session and cookie, then sends the user to Entra ID's sign-out page, which returns them to `/auth/signed-out`. A
   POST without the token is refused and the user stays signed in. If Entra ID can't be reached, the user is signed
   out of this service and sent straight to `/auth/signed-out`. Signing out ends only that session: a user signed in
   on another browser stays signed in there until its own limit ([ADR 0003](docs/adr/0003-concurrent-sessions.md),
   [ADR 0004](docs/adr/0004-sign-out-by-post.md)).

Return paths must be on this service and not under `/auth/` (checked after decoding); anything else returns the user to
`/`. A signed-in user who visits `/auth/sign-in` is sent straight on, so a link from another site can't end their
session by starting a new sign-in.

The access token is kept on the server for calls to the backend API, which validates it. It is never sent to the
browser.

### Routes that do not need sign-in

`/health`, static assets (`/public/...` and `/favicon.ico`), `/auth/sign-in`, `/auth/callback`, `/auth/signed-out`,
`/auth/timed-out`, `/auth/sign-out` (the page and the POST, which both need nothing but the CSRF token), the support
pages (`/report-a-problem`, `/accessibility-statement`, `/cookies` and `/privacy`), and
error pages. The footer links to the four support pages on every page, so they must work without signing in.

`/auth/timed-out` says "For your security, we signed you out" and why (the idle and absolute limits), and has a
"Sign in" button. The timeout warning's script goes to it when the countdown ends (see "The timeout warning" below).
A form posted when the session has ended (a POST that needs sign in and has no valid session) isn't sent to sign in, as
a page is, because the answer in it would be lost on the way: it gets the same page, with status 401 and "We did not
save your answer." under the heading. Nothing is sent to the API, none of the answer is shown or logged, and "Sign in"
returns the user to the form's address (its path, without a query). A page asked for with a GET and no valid session
still goes to sign in and then back to the page.

`/auth/stay-signed-in` (a POST with the CSRF token) is open too, so a session that has ended gets 401 with nothing in it
instead of a redirect to sign in (see "The timeout warning" below).

### The timeout warning

WCAG 2.2.1 (Timing Adjustable) says a time limit of 20 hours or less must be warned about, with at least 20 seconds to
respond, and the user must be able to extend it at least 10 times. The idle limit is 4 hours, so every page for a
signed-in user has a warning ([ADR 0014](docs/adr/0014-timeout-warning.md), LDATSPR-53). The decisions it records:

- **Why not HMRC's timeout dialog.** It was vetted (`hmrc-frontend` 7.48.0, Apache-2.0, 3 maintainers, no advisories,
  no install scripts), but its source sends "Stay signed in" as a `GET` with no CSRF token, signs out with a link and
  announces with `aria-live="assertive"`, which breaks the rules in the interim decisions, so the service has its own
  component and no new dependency.
- **The markup** is `src/server/common/templates/partials/app-timeout-warning.njk`, included by the layout for a
  signed-in user who has a CSRF token (not for anyone else). It is a closed native `<dialog>`, so with no JavaScript
  nothing is shown. The idle time (the shorter of `SESSION_COOKIE_TTL` and `SESSION_CACHE_TTL`, less a minute, because a
  session is saved at most once a minute), the warning time (`SESSION_WARNING_SECONDS`, 2 minutes by default) and the
  signed out address are in `data-` attributes, so no inline script is needed and the content security policy is
  unchanged. A user whose absolute limit (21 hours) comes before the idle time could end gets no warning, because the
  session ends then whatever they do and "Stay signed in" couldn't extend it (UD12).
- **The script** is `src/client/javascripts/components/timeout-warning.js`, a GOV.UK Frontend `ConfigurableComponent`
  started by `createAll`. It counts from when the page loads, because loading a page starts the idle time again on the
  server. At the warning time it opens the dialog with `showModal()` (focus moves into it, the page behind is inert and
  Tab stays inside), says "For your security, we will sign you out in 2 minutes." in a visually hidden `role="status"`
  (polite), and counts down on screen: whole minutes, then every second in the last minute. The status says the time
  again only at each whole minute, 30 seconds and 10 seconds, so a screen reader isn't interrupted every second.
- **Stay signed in** is a `govukButton` in a POST form with the CSRF token. The script sends it with `fetch` to
  `POST /auth/stay-signed-in`, and on 204 closes the dialog, returns focus to where it was and starts counting again, as
  often as the user likes until the absolute limit. Escape does the same. On 401 (the session has ended) it goes to
  `/auth/timed-out`. On any other failure the dialog stays open and says "We could not keep you signed in. Try again, or
  sign out."
- **Sign out** is a secondary `govukButton` in the same form, with `formaction="/auth/sign-out"`, so it is a native POST
  with the CSRF token ([ADR 0004](docs/adr/0004-sign-out-by-post.md)).
- **When the time runs out** the script goes to `/auth/timed-out` and sends nothing.
- **Other tabs.** A `BroadcastChannel` tells the tabs of the same browser when one is used (`{ type: 'activity', at }`),
  so a tab left open doesn't warn about, or sign the user out of, a session that is still alive, and when the user is
  signed out (`{ type: 'signed-out', reason, at }`, because the time ran out or because they chose to), so the other tabs
  go to the signed out page too. A message more than 5 seconds old, or of any other shape, is ignored, and a tab goes
  only to its own addresses, never one from a message.
- **Without JavaScript**, or in a browser with no `<dialog>`, there is no warning. The limits still apply on the server,
  and `/auth/timed-out` and "We did not save your answer." say what happened. The accessibility statement says so.

**Follow-up: a 401 from the catalogue API on a POST.** A form posted with a valid session can still get a 401 from the
catalogue API, for example when its access token has been withdrawn. The UI then drops the session and sends the user
to sign in again (a 303 to `/auth/sign-in`, `src/server/common/helpers/catalogue-api/error-response.js`), without
saying "We did not save your answer.", which only a POST with no valid session says. The answer is lost on the way, as
it was before. A later pull request should show the same page for this case.

**Request for a Defra exception.** The warning is a component that isn't in the GOV.UK Design System. The team has yet to
ask Defra's design and standards contacts for an exception, and has yet to have the warning tested with assistive
technology: see the request in [ADR 0014](docs/adr/0014-timeout-warning.md). It uses only GOV.UK Frontend's styles and the
browser's own `<dialog>`, follows HMRC's published service timeout pattern, and adds no dependency.

**Manual checks** (they can't be automated; do them for each release that changes the warning, with a short idle time
such as `SESSION_COOKIE_TTL=300000 SESSION_CACHE_TTL=300000 SESSION_WARNING_SECONDS=60`):

1. With a keyboard only: the warning opens, focus is on "Stay signed in", Tab and Shift+Tab stay inside it, Enter on
   "Stay signed in" closes it and returns focus to where it was, Escape does the same, and "Sign out" signs you out.
2. With VoiceOver on macOS with Safari, and NVDA with Firefox or Chrome on Windows: the dialog is announced with its
   heading and the time, the time is said again only at whole minutes, 30 seconds and 10 seconds, and a failure
   (stop the service, then press "Stay signed in") is announced.
3. At 320 px wide and at 200% zoom the dialog fits without scrolling sideways (`node scripts/check-reflow.mjs` checks
   the markup; look at it open in a browser too).
4. Turn JavaScript off: every page works, there is no warning, and when the session ends the user is sent to sign in.

### Environment variables

| Name                                  | Purpose                                                                                                                                                                                                                                                                      | Default                                              | Required      |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------- |
| `ENTRA_TENANT_ID`                     | Entra ID tenant (directory) ID. Used to find Entra ID at `https://login.microsoftonline.com/<tenant>/v2.0/.well-known/openid-configuration`                                                                                                                                  | Placeholder GUID locally, none in production         | In production |
| `ENTRA_CLIENT_ID`                     | Application (client) ID of this service's own App Registration. The backend checks it as the token's `azp` claim                                                                                                                                                             | Placeholder GUID locally, none in production         | In production |
| `ENTRA_API_CLIENT_ID`                 | Application (client) ID of the backend API's App Registration, which exposes the API scope the UI asks for                                                                                                                                                                   | Placeholder GUID locally, none in production         | In production |
| `ENTRA_API_SCOPE`                     | Name of the API scope the backend API's App Registration exposes, requested as `api://<ENTRA_API_CLIENT_ID>/<ENTRA_API_SCOPE>`                                                                                                                                               | `access_as_user`                                     | No            |
| `APP_BASE_URL`                        | Public address of this service, used for the callback and signed-out addresses. Must use `https://` in production                                                                                                                                                            | `http://localhost:3000` locally, none in production  | In production |
| `ENTRA_RESPONSE_MODE`                 | How Entra ID returns the sign-in response: `form_post` or `query`                                                                                                                                                                                                            | `form_post` in production, `query` locally           | No            |
| `ENTRA_TOKEN_PROVIDER`                | Where the federated credential token comes from: `web-identity` or `mock`. Production refuses `mock`                                                                                                                                                                         | `web-identity` in production, `mock` locally         | No            |
| `ENTRA_FEDERATED_CREDENTIAL_AUDIENCE` | Audience of the AWS STS token. Must match the federated credential                                                                                                                                                                                                           | `api://AzureADTokenExchange`                         | No            |
| `ENTRA_STATE_COOKIE_SECURE`           | Only send the sign-in state cookie over HTTPS. Production refuses `false`                                                                                                                                                                                                    | `true` in production, `false` locally                | No            |
| `ENTRA_STATE_COOKIE_SAME_SITE`        | SameSite setting of the sign-in state cookie: `None` (needed for `form_post`) or `Lax`                                                                                                                                                                                       | `None` in production, `Lax` locally                  | No            |
| `SESSION_COOKIE_PASSWORD`             | Secret that encrypts the session, sign-in and sign-in state cookies. At least 32 characters. Set it as a secret in the CDP Portal                                                                                                                                            | A development-only value locally, none in production | In production |
| `SESSION_COOKIE_SECURE`               | Only send the session and sign-in cookies over HTTPS. Production refuses `false`                                                                                                                                                                                             | `true` in production, `false` locally                | No            |
| `SESSION_COOKIE_TTL`                  | How long the session and sign-in cookies last after the user's last request, in milliseconds                                                                                                                                                                                 | 4 hours                                              | No            |
| `SESSION_CACHE_TTL`                   | How long a session (including the user's details and tokens) is kept in Redis after the user's last accepted request, in milliseconds. An accepted request saves the session again, at most once a minute                                                                    | 4 hours                                              | No            |
| `SESSION_ABSOLUTE_TTL`                | How long a session lasts after sign-in, however active the user is, in milliseconds. A whole number of seconds above 0, and at most 21 hours, so it can't be turned off or lengthened                                                                                        | 21 hours                                             | No            |
| `SESSION_WARNING_SECONDS`             | How long before the idle limit (the shorter of `SESSION_COOKIE_TTL` and `SESSION_CACHE_TTL`) the timeout warning opens, in seconds, and so how long the user has to answer it. A whole number from 20 (WCAG 2.2.1) to 600, and at least a minute shorter than the idle limit | 120 (2 minutes)                                      | No            |
| `SIGN_IN_STATE_TTL`                   | How long the state kept before sign-in lasts, in milliseconds: the sign-in state cookie and the page the user asked for. A whole number of seconds above 0, and at most 1 hour                                                                                               | 10 minutes                                           | No            |
| `FEEDBACK_EMAIL`                      | The team mailbox for feedback and for reporting a problem, shown on the support pages. A team mailbox, never a person's address                                                                                                                                              | `feedback@example.gov.uk` (a placeholder) locally    | In production |
| `BACKEND_API_URL`                     | The catalogue backend's address. Outside `local` it must be the backend's CDP address, `https://livestock-data-catalogue-backend.<ENVIRONMENT>.cdp-int.defra.cloud`; when `local`, a host on this machine (`localhost`, `127.0.0.1`, `[::1]` or `host.docker.internal`)      | `http://localhost:3001` locally, none in production  | In production |
| `BACKEND_API_TIMEOUT_MILLISECONDS`    | How long to wait for each call to the backend, in milliseconds, from 1 to 60000                                                                                                                                                                                              | 5000                                                 | No            |
| `REFERENCE_DATA_CACHE_SECONDS`        | How long the reference lists, and the names of organisations and delivery groups, stay in each instance's memory, in seconds, from 1 to 3600                                                                                                                                 | 300                                                  | No            |
| `USER_PERMISSIONS_CACHE_SECONDS`      | How long a user's catalogue roles stay in their server-side session, in seconds, from 1 to 3600                                                                                                                                                                              | 300                                                  | No            |
| `ENVIRONMENT`                         | The environment: `local`, or a CDP environment such as `dev`. CDP sets it. The service refuses to start without it                                                                                                                                                           | None. The dev scripts and `compose.yml` set `local`  | Always        |

Whenever `ENVIRONMENT` isn't exactly `local` (every CDP environment), the service also refuses to start unless
`NODE_ENV` is `production`, `LOG_FORMAT` is `ecs`, `LOG_ENABLED` isn't `false` and `LOG_LEVEL` is `warn`, `info`, `debug`
or `trace`. It refuses any `LOG_REDACT` setting, so a CDP environment can't turn off the security events in the logs
or weaken the redaction of headers. In production the logs always remove the `authorization`, `cookie` and `referer`
request headers (a referer can hold the address of the page before, with its search words) and the response headers. The
errors name the variables, never their values.
In production (`NODE_ENV=production`, which includes every CDP environment) the service refuses to start if
`ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_API_CLIENT_ID`, `APP_BASE_URL`, `SESSION_COOKIE_PASSWORD`,
`BACKEND_API_URL` or `FEEDBACK_EMAIL` is missing, if `FEEDBACK_EMAIL` is the placeholder `feedback@example.gov.uk`, if `APP_BASE_URL`
doesn't use `https://`, if `ENTRA_TOKEN_PROVIDER` is `mock`, or if `SESSION_COOKIE_SECURE` or
`ENTRA_STATE_COOKIE_SECURE` is `false`. The error names the variables but never prints their values.

Whenever `ENVIRONMENT` isn't exactly `local`, the service also refuses to start unless `BACKEND_API_URL` is exactly
the backend's CDP address for that environment, `https://livestock-data-catalogue-backend.<ENVIRONMENT>.cdp-int.defra.cloud`
(CDP's pattern for one service calling another; a trailing slash or capital letters are fine, a port, path, query or
credentials are not), and unless `ENVIRONMENT` is made of lower case letters, numbers and hyphens. A changed setting
can't send users' access tokens to another host.

[.env.example](./.env.example) lists the variables for local use.

### CDP configuration

- Set `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_API_CLIENT_ID`, `APP_BASE_URL`, `BACKEND_API_URL` and `FEEDBACK_EMAIL` for each environment in the CDP Portal
  (`cdp-app-config`). They aren't secrets. For dev, `APP_BASE_URL` is
  `https://livestock-data-catalogue-ui.dev.cdp-int.defra.cloud` and `BACKEND_API_URL` is
  `https://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud`. `FEEDBACK_EMAIL` is the team mailbox, never a
  personal address, and is never committed: the code and tests use only the placeholder `feedback@example.gov.uk`.
- CDP sets `ENVIRONMENT` itself (for example `dev`), so don't set it in `cdp-app-config`. In a CDP environment the
  service then needs `NODE_ENV=production`, ECS logs, logging on, and no `LOG_REDACT`: don't override them.
- Make sure `SESSION_COOKIE_PASSWORD` is set as a secret for each environment in the CDP Portal (Secrets tab) before
  deploying. The service won't start without it.
- Calls to Entra ID and AWS STS go through the platform proxy. CDP sets `NODE_USE_ENV_PROXY=1`, `HTTPS_PROXY` and
  `NO_PROXY` on every service (see [Proxy](#proxy) and
  [CDP's proxy guide](https://github.com/DEFRA/cdp-documentation/blob/main/how-to/proxy.md)).
  `login.microsoftonline.com` and `.amazonaws.com` are on CDP's default allow list, so no proxy change is needed.
- Ask for a federated credential on the App Registration for each environment, as described in
  [CDP's App Registration guide](https://github.com/DEFRA/cdp-documentation/blob/main/how-to/federated-credentials/web-identity-app-reg.md):
  - scenario: Other issuer
  - issuer: the environment's `CDP_JWT_ISSUER`
  - subject: `arn:aws:iam::<AWS_ACCOUNT>:role/livestock-data-catalogue-ui`
  - audience: the value of `ENTRA_FEDERATED_CREDENTIAL_AUDIENCE` (`api://AzureADTokenExchange` by default)

### App Registration settings

There are 2 App Registrations, as in the backend's README: the UI's, which this service signs users in with
(`ENTRA_CLIENT_ID`), and the backend API's, which exposes the API scope and holds the app roles (`ENTRA_API_CLIENT_ID`).
Use the `O365_DefraDev` tenant for local and lower environments and the `Defra` tenant for higher environments,
including production; CCoE makes the changes.

On the UI's App Registration (`ENTRA_CLIENT_ID`):

- Web redirect URIs, for each environment: `<APP_BASE_URL>/auth/callback` and `<APP_BASE_URL>/auth/signed-out`. For
  dev: `https://livestock-data-catalogue-ui.dev.cdp-int.defra.cloud/auth/callback` and
  `https://livestock-data-catalogue-ui.dev.cdp-int.defra.cloud/auth/signed-out`.
- The API permission for the backend API's scope (`ENTRA_API_SCOPE`, default `access_as_user`), with admin consent.
- The Microsoft Graph `offline_access`, `openid`, `profile`, `email` and `User.Read` delegated permissions, with admin
  consent. Without `User.Read` users can't finish signing in, and without `offline_access` there is no refresh token.
- A federated credential for each environment (see [CDP configuration](#cdp-configuration)).
- "Assignment required" turned on for the Enterprise Application, with only the staff (or security groups) who need
  the catalogue assigned. Without it, any account in the tenant, including guest accounts, can sign in.
- The optional `login_hint` claim in the ID token, so sign-out can skip Entra ID's account picker.
- No front-channel logout URL: the service doesn't support it yet.

On the backend API's App Registration (`ENTRA_API_CLIENT_ID`):

- An exposed API scope named `ENTRA_API_SCOPE` (default `access_as_user`), with the Application ID URI
  `api://<ENTRA_API_CLIENT_ID>`, and consent "Admins only".
- The UI's App Registration as the scope's only authorised client application.
- The app roles. The UI doesn't read them from the ID token, which won't carry them, so it doesn't store roles in the
  session. The backend checks them, and `GET /v1/me` tells the UI which roles the user has.

The backend's `ENTRA_ALLOWED_CLIENT_IDS` holds the same value as this service's `ENTRA_CLIENT_ID`.

### Signing in locally

There is no local sign-in yet. Locally the service starts and `/health` works, but every page redirects to
`/auth/sign-in`, which can't complete without the real App Registration. The pages that don't need sign-in (for
example `/cookies` and `/auth/signed-out`) work, but in `npm run dev` their styles and scripts don't load, because the
Vite development server's asset route also needs sign-in.

`docker compose up` runs this service with `NODE_ENV=production`, so it won't start without real Entra ID values, an
`https://` `APP_BASE_URL`, a `BACKEND_API_URL`, a `SESSION_COOKIE_PASSWORD` and secure cookies.

### Personal data

While a user is signed in, Redis holds their Entra ID object ID, name, email address, login hint, and
access and refresh tokens. They are kept for `SESSION_CACHE_TTL` after the user's last accepted request (saved again at most once a minute), and deleted when
the user signs out. The session store (yar) also holds, for at most `USER_PERMISSIONS_CACHE_SECONDS`, the user's
catalogue roles and registered person ID, read from the backend, tied to their user ID and emptied when they sign in or
out. The user's access token goes only to the backend (`BACKEND_API_URL`, checked at start-up) and never to the browser.
Logs never contain tokens, names, email addresses or object IDs. The request log records each
request's path, never its query string, because search words are kept in the address. Sign-in and session failures log a
fixed reason and a short code (such as `invalid_grant`), never the error message, which can hold details from Entra ID.
The logger as a whole keeps this promise (`src/server/plugins/logger-options.js`): errors are logged with their type, a
safe code and their stack frames, never their message, and the messages `@defra/hapi-auth-oidc` writes to the shared
`request.logger` are cleaned, so the token refresh message loses the user's name and the sign-in failure messages lose
Entra ID's error text. A test reads the installed library and fails if its wording changes.
CDP's own proxy logs still hold the full address, query string included (UD10 in the UI plan).

While a user signs in, the address of the page they asked for is kept for `SIGN_IN_STATE_TTL`, so they can be returned
to it. For a search that address includes the search words (UD10), so the privacy notice says so, with the configured time.

A catalogue user also sees other people's details on a data asset's page: the current Data Owner's and Data Stewards'
names, organisations and email addresses, and the creator's and last reviewer's names. They come from the API, which reads
them from Microsoft Entra ID, and the UI keeps no copy: not in the session, not in a cache and not in a log. The
privacy notice says so.

A catalogue administrator who registers a person (U12) is the one exception to "no copy": the name they type to find
someone, and the Object ID, name and email address of each person Microsoft Entra ID found (at most 25), are kept in their
server-side session only until they choose one. Then only the chosen person's Object ID and name are kept (no email
address, and none of the others), until the person is registered, a new search or opening the page to find someone
forgets them, or the session ends (signing out or in resets it). The name of the person just registered is kept until the
confirmation page has shown it once. They are never in an address (the name goes in a POST form to the UI and in a POST
body to the API), never in a log, and the chosen Object ID is always one of those kept, never taken from a form alone. The
privacy notice says so.

A manager who opens a data asset's change history (U21) sees the name of each person who changed it, and the role they
acted in, and the old and new values can name other staff too (the data owners, data stewards, data custodians and
contact points a change added, ended or changed). The API reads each name from Microsoft Entra ID when it sends the history and never stores it, and the UI keeps no
copy: not in the session, not in a cache and not in a log. The history is read only after the user is shown to manage the
data asset, and only a manager can see it. The privacy notice has a section about it.

The cookies page, the accessibility statement and the privacy notice read `SESSION_COOKIE_TTL` and `SESSION_CACHE_TTL`,
so the times they give follow the settings. Tests check each cookie on the cookies page against the cookies the server
registers, so a new cookie, or a changed name or lifetime, fails the build until the page is updated.

### Cookies and analytics

The service uses essential cookies only: no analytics and no other non-essential cookies in Phase 1, so there is
no cookie banner and nothing to accept or reject ([ADR 0001](docs/adr/0001-no-analytics-in-phase-1.md)). The template's
Google Tag Manager, analytics cookie, banner and `GOOGLE_TAG_MANAGER_KEY` setting are removed, and the content
security policy names no Google host. If analytics is ever agreed, the change that adds it puts back only the hosts it
needs, after the data protection impact assessment (DPIA) and an update to the privacy notice.

Every page, including error pages, and every redirect sends `Cache-Control: no-store`, so browsers don't keep pages
(and their names, email addresses and CSRF tokens) in their cache or for the Back button. Files (assets and the
favicon) and the JSON health check don't send it.

## Error pages

`src/server/plugins/error-pages.js` replaces the framework's errors with the GOV.UK patterns, built from
`src/server/routes/error/not-found.njk` and `problem.njk`:

- an address that doesn't exist shows "Page not found", with status 404;
- anything else that goes wrong, such as a server error, a request refused for a missing CSRF token or a request that
  isn't valid, shows "Sorry, there is a problem with the service", with the status it had (500, 403, 400, 429, 503 and so
  on).

The pages say what to do and link to Report a problem. They never show a stack trace, an error message, an error code or
the status number. A server error is logged at `error` with its stack, and a refused request is logged at `warn` with
only its status. Tests check each page's title, heading and wording, that no details reach a page, and axe.

## Security headers

Every response, including error pages, redirects, files and the health check, sends:

- `Strict-Transport-Security`, `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY`, from hapi's route
  security options in `src/server/server.js`
- `Referrer-Policy: no-referrer`, so no address (and no search words in it) goes to another site
- no `X-XSS-Protection` header (`xss: false`), because browsers have removed that feature and it can add flaws
- `Permissions-Policy`, which turns off the browser features the service doesn't use (camera, microphone, geolocation,
  payment, USB and the others listed in `src/server/plugins/security-headers.js`)
- `X-Robots-Tag: noindex, nofollow`, because the service is for signed-in staff and has nothing to index
- a CSRF cookie (`crumb`) that is `HttpOnly` and `SameSite=Strict`, set explicitly in `src/server/plugins/csrf.js`: the
  token reaches forms from the server-rendered page, not from JavaScript
- a `Content-Security-Policy` (`src/server/plugins/content-security-policy.js`) that allows only this service's own
  scripts, styles, images, fonts and connections: `connect-src` is `'self'` only, with no `wss` and no `data:`.
  `form-action` is `'self'` and Entra ID's login origin (`https://login.microsoftonline.com`, taken from the sign-in
  discovery address), because the sign-out form is answered with a redirect to Entra ID's sign-out page and browsers
  check a form's redirects against `form-action`

## Branding and page layout

The catalogue is a Defra staff service that isn't on GOV.UK, so it follows
[Defra's branding guidance](https://digital.defra.gov.uk/design/branding) and GOV.UK Frontend's
[Using GOV.UK Frontend without GOV.UK branding](https://frontend.design-system.service.gov.uk/using-govuk-frontend-without-govuk-branding/).
Every page extends `src/server/common/templates/layouts/page.njk`, which has:

- the Generic header (`govukGenericHeader`) with the Defra logo, which screen readers skip, and the service name in
  Defra's brand colour. It has no GOV.UK crown logo, GOV.UK logotype or GOV.UK header
- the service navigation (`govukServiceNavigation`), with links only for a user who is signed in
- the phase banner (`govukPhaseBanner`), "Alpha", with a "feedback" link to `/report-a-problem`
- our own footer, `src/server/common/templates/partials/app-footer.njk`, because there is no generic footer component
  and services off GOV.UK must not use the GOV.UK footer
- page titles as "[page title] – Livestock Data Catalogue", with "Error: " first when the page shows errors, and just
  "Livestock Data Catalogue" on the home page

How it is built, and what to change:

- **Names.** `serviceDisplayName` in [src/config/config.js](./src/config/config.js) ("Livestock Data Catalogue") is the
  name pages show. `serviceName` (`livestock-data-catalogue-ui`) stays the machine name for logs, cookie names and
  cache keys.
- **Font and colour.** [`_govuk-frontend.scss`](./src/client/stylesheets/_govuk-frontend.scss) sets `$govuk-font-family`
  to Helvetica or Arial, so GDS Transport and its font files aren't built, and sets the `brand` colour in
  `$govuk-functional-colours` to Defra's contrast-safe organisation colour from GOV.UK Frontend. No hex value is copied.
  `src/config/nunjucks/context/theme-colour.js` reads the same colour for the browser's theme colour (`themeColor`).
  `src/client/stylesheets/application.test.js` compiles the Sass and checks both.
- **Icons, manifest and sharing image.** [src/client/assets](./src/client/assets) holds Defra's published favicons
  (`favicon.ico` and `favicon.svg`, from [Defra's digital service manual](https://digital.defra.gov.uk/design/branding)),
  the Defra logo, and the mobile home screen icons, mask icon, sharing image and manifest. Those icons and the sharing
  image are Defra's published favicon and logo, made into the other sizes and formats; none is a GOV.UK image. They keep
  the file names GOV.UK Frontend uses (`govuk-icon-180.png`,
  `govuk-icon-192.png`, `govuk-icon-512.png`, `govuk-icon-mask.svg`, `govuk-opengraph-image.png` and `manifest.json`),
  because GOV.UK Frontend's template links them by those names. [vite.config.js](./vite.config.js) copies the folder
  to `.public` as it is (`publicDir`), so the names have no hash and the manifest's icon paths work. They are served
  from `/public/images/...` and `/public/manifest.json`. Replace the icons and the sharing image if Defra publishes
  its own.
- **Footer links.** "Report a problem", "Accessibility statement", "Cookies" and "Privacy", and the Open Government
  Licence statement, show on every page, so they work without signing in.

## The catalogue API

Every catalogue page reads from or writes to the backend API, through one server-side client (UD5 in the UI plan,
[LDATSPR-36](https://eaflood.atlassian.net/browse/LDATSPR-36)). Browsers never call the API. The UI decides no permission
and no business rule: it shows what the API says and the API checks every request again
([ADR 0005](docs/adr/0005-the-ui-decides-no-permission.md)).

The code is in `src/server/common/helpers/catalogue-api/`:

| File                  | What it does                                                                                          |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| `client.js`           | `fetch`, the timeout, the headers, `If-Match`, and the refusal to call without an access token        |
| `errors.js`           | `CatalogueApiError`, and the table that says what every API error code means for the user (UD7)       |
| `form-errors.js`      | Turns the field errors of an API error into GOV.UK error summary items and error messages             |
| `response-schemas.js` | Joi checks on the parts of each response the UI reads, and re-exports the next 2 files                |
| `change-schemas.js`   | The answers to a change inside the catalogue, each with `meta.returnedToDraft` where the API gives it |
| `admin-schemas.js`    | What the administration pages read: organisations, delivery groups, people, directory users           |
| `schema-parts.js`     | The limits and the shape of a resource that the schemas share                                         |
| `json-api.js`         | Reads resources, included records and errors                                                          |
| `path-patterns.js`    | The patterns and Joi schemas for IDs that go into a path, and the helpers that build paths from them  |
| `list-all.js`         | Follows `links.next` to the end of a choice or name list (UD24)                                       |
| `reference-data.js`   | The 16 reference lists, kept in each instance's memory (UD11)                                         |
| `capabilities.js`     | What the signed-in user may see, from `GET /v1/me`, kept in their session (UD4)                       |
| `error-response.js`   | Turns an API error that no page handled into the page the user should see                             |

### Calling the API from a page

The `catalogue-api` plugin gives every request `request.catalogueApi`:

```js
const { body, revision } = await request.catalogueApi.get(
  '/v1/data-assets/DA11111',
  {
    query: { include: 'organisation' },
    schema: dataAssetDocument
  }
)

await request.catalogueApi.patch('/v1/data-assets/DA11111', {
  body: {
    data: {
      type: 'dataAssets',
      id: 'DA11111',
      attributes: { titleName: 'A title' }
    }
  },
  revision // the data asset's revision (its ETag), sent back as If-Match
})
```

`get`, `post`, `patch` and `delete` take a path under `/v1` and these options: `query`, `body` (a JSON:API document),
`revision` (a whole number from 1, sent as `If-Match: "<revision>"`) and `schema` (a Joi schema the successful body must
match). They return `{ status, body, revision, cacheControl }`, where `revision` is read from the `ETag`.

Every call:

- sends the signed-in user's own access token, from their server-side session, as `Authorization: Bearer`. It is never
  sent to the browser, and a session with no token never calls `fetch`;
- sends `Accept: application/vnd.api+json` (and the same `Content-Type` with a body) and CDP's request ID in
  `x-cdp-request-id`, through `withTraceId` from `@defra/hapi-tracing`;
- stops waiting after `BACKEND_API_TIMEOUT_MILLISECONDS`, whether it is waiting for the answer or the body;
- reads at most 5 MB of an answer, checking the declared length and counting the bytes as they arrive, and treats a larger
  answer as invalid (the problem page with status 502). A failed schema check logs at most 10 members;
- never follows a redirect, and only calls `BACKEND_API_URL`: the path must be `/v1` followed by segments of letters,
  numbers, underscores and hyphens, so the address can't be changed into another host or a query. Every ID that goes
  into a path is checked first (see [IDs in API paths](#ids-in-api-paths));
- goes through the CDP proxy without any code here (see [Proxy](#proxy)).

#### IDs in API paths

Never put a raw `request.params` value (or anything from a form or the API) into a path. Validate it with the one pattern
for what it is, in `path-patterns.js`, and build the path with its helper, which checks again:

```js
import {
  dataAssetIdentifierSchema,
  dataAssetPath,
  recordPath,
  uuidSchema
} from '#/server/common/helpers/catalogue-api/path-patterns.js'

// In the route: the handler only ever sees an ID that matches
options: {
  validate: {
    params: Joi.object({ identifier: dataAssetIdentifierSchema })
  }
}

// In the handler
await request.catalogueApi.get(
  dataAssetPath(request.params.identifier, 'distributions')
)
await request.catalogueApi.get(
  recordPath('organisations', request.params.organisationId)
)
```

| What                     | Pattern and schema                                                    |
| ------------------------ | --------------------------------------------------------------------- |
| A data asset identifier  | `dataAssetIdentifierPattern`, `dataAssetIdentifierSchema` (`DA11111`) |
| A record's ID            | `uuidPattern`, `uuidSchema` (a UUID in lower case)                    |
| A reference value's code | `referenceCodePattern`, `referenceCodeSchema` (at most 50 characters) |

The patterns are the ones in the pinned contract, and a test compares them. The parts of a path after the ID
(`'distributions'`) are fixed names the code writes, never user input, and the helpers refuse anything else. A test fails
if a source file builds a `/v1/` path from `params`, `payload` or `query` in a template.

Calls that don't depend on each other should run together with `Promise.all`, so a page waits for at most one timeout
for what it reads, and a save that needs two steps waits for at most two.

### When an API call fails

The client throws a `CatalogueApiError` with a `kind` and the API's `errors`, each with its `code`, `status`, `pointer` or
`parameter` and meta, but never the API's `title` or `detail`, which can hold what a user typed. The error's message holds
only a code, never a token. A page catches the errors it expects, and everything else is shown by the `catalogue-api`
plugin, which gives the error the status of the page the user should see and lets the error pages draw it:

| Error                                                                                                 | What the user sees                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 401                                                                                                   | The first time, the session is dropped and the user is sent to `/auth/sign-in?next=<the page>`, with a 303                                                 |
| A second 401, or one within 5 minutes of signing in, or a session with no usable sign-in time         | "Sorry, there is a problem with the service" with status 503, logged at `error`, so a backend that refuses every token can't cause a sign-in loop          |
| `FORBIDDEN`, `NOT_FOUND`, `DATA_STEWARD_ONLY`, `ASK_CATALOGUE_ADMINISTRATOR`, `NO_CURRENT_DATA_OWNER` | "Page not found" with status 404. A 403 is logged at `warn` as a security event                                                                            |
| A field code, such as `REQUIRED`, `UNKNOWN_CODE` (even with a 404) or `NAME_IN_USE`                   | An error message on the field, if the page asks for it with `formErrorsFrom`; otherwise the problem page with status 500, logged at `error` as a UI defect |
| A refusal, publication check or changed revision (409, 412) that the page didn't handle               | The problem page with status 500, logged at `error`                                                                                                        |
| A code the UI never causes, or one it doesn't know                                                    | The problem page with status 500, logged at `error` with the code and the route                                                                            |
| 429                                                                                                   | The problem page with status 429, logged at `warn`                                                                                                         |
| `UNEXPECTED`, `DIRECTORY_UNAVAILABLE`, another 5xx, a timeout or a network failure                    | The problem page with status 503, logged at `error`. `error.mayHaveSaved` is true for a change that timed out                                              |
| A response that fails its schema                                                                      | The problem page with status 502, logged at `error` with the members that failed, never their values                                                       |

The UI decides by the code, never by the status alone. `errors.js` has a meaning for every code in the pinned contract,
and a test fails when the backend adds one the table doesn't have.

A page shows field errors like this:

```js
try {
  await request.catalogueApi.patch(path, { body, revision })
} catch (error) {
  const formErrors = formErrorsFrom(error, {
    '/data/attributes/titleName': {
      id: 'title-name',
      messages: { REQUIRED: 'Enter a title' }
    }
  })
  if (!formErrors) {
    throw error // not a field error this page expects: the problem page
  }
  // formErrors.errorSummary and formErrors.fieldErrors are for the GOV.UK macros
}
```

### Lists and reference data

- `listAll(client, '/v1/organisations')` asks for 100 items a page and follows `links.next` to the end, because the API
  pages every list at 10 by default. It refuses a `next` link to anywhere but the same list, and stops at 50 pages.
- `getReferenceList(client, 'domains')` gives one of the 16 reference lists. A list is kept for
  `REFERENCE_DATA_CACHE_SECONDS` (5 minutes) in each instance's memory, shared by every user, and for no longer than the
  API's `Cache-Control: public, max-age=300` allows. It is not kept in Redis, which CDP frontends use for short-lived
  session state only, and the lists hold no personal data. Users who ask for a list that isn't kept at the same moment share one fetch; a user who saw the shared fetch fail asks again with their own token, so one user's refused token is never another's error. `dropReferenceList(name)` drops a list from this instance after
  an administrator adds a value, and other instances show it within 5 minutes.
- `getRecordNames(client, '/v1/organisations')` (and `/v1/delivery-groups`) gives the names of every organisation or
  delivery group by ID, read to the end of the paged list. They are kept for the same `REFERENCE_DATA_CACHE_SECONDS` in
  each instance's memory, shared by every user and shared between users who ask at the same moment, in the same way
  (`shared-cache.js`). Names are not personal data, and every catalogue user may read the lists. Callers get a copy of
  the `Map`. `dropRecordNames(path)` drops a list after an administrator changes it.

### The navigation and the user's capabilities

The `user-capabilities` plugin reads `GET /v1/me` before each page for a signed-in user and keeps the roles and the
registered person in their session for `USER_PERMISSIONS_CACHE_SECONDS` (5 minutes), so most pages make no call
([ADR 0006](docs/adr/0006-user-capabilities-from-the-api.md)). It skips `/auth/` and `/public/`, so signing out never needs
the backend. If `GET /v1/me` answers 403 the user sees the problem page with status 403 and a security event is logged once; the refusal is kept in their session for 60 seconds, so the next requests make no call. On a page that is open to everyone (auth mode `try`, such as the footer pages) any failure to read the roles leaves the navigation with only the links everyone may see ("Data assets") and "Sign out", and the page still opens.

`src/config/nunjucks/context/navigation-items.js` lists the navigation's links. A link is shown only when its page is built
(`isBuilt`) and its `isVisibleTo` rule says the user's capabilities allow it, then "Sign out". **To add a link, the pull
request that builds the page changes that item's `isBuilt` to `true`.** A test fails if a link marked built isn't a route.

### The pinned contract and testing

`contracts/backend/openapi.yaml` is a pinned copy of the backend's OpenAPI document, updated on purpose in the pull request
that needs a newer one (see its [README](contracts/backend/README.md), which records the backend release and a checksum).
Tests never call a backend. They replace `fetch` with `vitest-fetch-mock` through `test-helpers/catalogue-api.js`
(`stubBackend`), and answer with the examples in the pinned contract through `test-helpers/openapi.js`
(`exampleResponse`). A test that needs a page signed in gives the injected credentials an `accessToken`, and the stub
answers `GET /v1/me` as a data steward unless the test says otherwise.

### Running against a local backend

Page tests use the stubbed backend. To try the UI against a real local backend, run the backend on port 3001 (the default
`BACKEND_API_URL` is `http://localhost:3001`; when `ENVIRONMENT` is `local` only `localhost`, `127.0.0.1`, `[::1]` and `host.docker.internal` are accepted, so a token can't leave the machine). The backend's local
seed data is in its draft pull request #18 and isn't merged. Signing in still needs the real Entra ID App Registrations,
because there is no local sign-in, and the backend needs the same tenant and client IDs as this service. Whenever
`ENVIRONMENT` isn't `local` only the backend's CDP address is accepted.

## Support pages

| Page                    | Address                    | Content                                                                                                   |
| ----------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------- |
| Report a problem        | `/report-a-problem`        | How to report a problem or give feedback, by email to `FEEDBACK_EMAIL`. The phase banner's link goes here |
| Accessibility statement | `/accessibility-statement` | In the structure of the GOV.UK model statement                                                            |
| Cookies                 | `/cookies`                 | Every cookie the service sets, with its name, purpose and expiry                                          |
| Privacy notice          | `/privacy`                 | Who is responsible, what the service holds and shows, how long it keeps it, rights and contacts           |

Anyone can open them, signed in or not. They take the email address from `FEEDBACK_EMAIL` (see
[Environment variables](#environment-variables)), and the times from the session settings, so they cannot go out of
date when a setting changes.

Agree the privacy notice and the accessibility statement before the service holds real data. The privacy notice says
on the page that it is a draft; remove that warning when Defra's data protection team has agreed it. The accessibility
statement says the service has not been tested, and lists one known problem: there is no warning before a session
ends (WCAG 2.2.1). Update it after an accessibility test, and when a warning is added.

Keep both accurate. Whoever adds a page, a cookie, or something the service holds or shows about people updates them in
the same pull request.

## Catalogue pages

The pages catalogue users start from. They need sign-in, and each reads what it shows from the catalogue API through
`request.catalogueApi` (see [The catalogue API](#the-catalogue-api)). The UI decides no permission: the API's catalogue
view returns only published and deprecated data assets, and the pages show what it returns.

| Page       | Address                     | Plan item | What it shows                                                                                                                                                  |
| ---------- | --------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home       | `/`                         | U8        | A search form, the catalogue by domain and by owning organisation, and the 5 most recently updated data assets (UI-PAGES.md 4.1)                               |
| Search     | `/data-assets`              | U9        | Search words, filters with counts, selected filters, results 10 to a page and pagination (UI-PAGES.md 4.2). The "Data assets" link in the navigation goes here |
| Data asset | `/data-assets/{identifier}` | U10       | A published or deprecated data asset: its details, who is responsible, and its distributions (UI-PAGES.md 4.3)                                                 |

Code: `src/server/routes/home/` (the controller, the view model in `home-view.js` and `index.njk`) and
`src/server/routes/data-assets/` (`search-query.js` reads the address, `search-data.js` asks the API,
`search-view.js` builds what `search.njk` shows, and `search-controller.js` joins them; `data-asset-*.js` build the data
asset page: the lists of names, the sections, the people, the distributions and the related items, and
`data-asset-controller.js` joins them). Shared by the
catalogue pages, in `src/server/common/helpers/`: `format-values.js` (dates as "25 November 2026", sizes, `https`
addresses and text cut for results), `pagination.js`, and `data-assets/` (name maps for codes and IDs, the search
filters and addresses, and the reader that turns a list of data assets into results).

The home page asks the API for `GET /v1/data-assets?sort=-modificationDate&page[size]=5`, whose `meta.facets` give the
browse tables, and for the data asset types' names. With no published data assets it says "There are no published data
assets yet." in place of the tables. An API failure shows the problem page (see
[When an API call fails](#when-an-api-call-fails)).

### Search

The search page keeps its words and filters in the address (UD10), so results can be bookmarked and the back button works.
The request log records the path only, never the query string, and the page never logs the words. CDP's own proxy
logs still hold the full address, so the data protection lead is told (UQ4). A person's name is never put in an address.

The page reads only these parameters, and ignores the rest: `q`, `type`, `domain`, `category`, `organisation`,
`delivery-group` and `page`.

- `q`: trimmed, runs of spaces made single, in Unicode NFC, at most 100 characters. A `q` given more than once counts as
  no search words. Over 100 characters (or when the API says `SEARCH_TERMS_TOO_LONG`) the page shows the GOV.UK error
  pattern with status 400, keeps the words, asks the API for no results, and shows every filter's options without counts.
- Filter values: a code (at most 50 characters of capital letters, numbers, `_` and `-`) or, for organisations and
  delivery groups, a UUID. Anything else is dropped before it is sent, and a value that no list names is never ticked or
  listed. The API ignores unknown values too. Only the first 100 values of a filter are read, and the rest are dropped,
  not refused.
- `page`: a whole number from 1 (at most 6 digits). Anything else, or a page past the last, goes back to page 1 with the
  same search, with a 303.

Results, counts and options come from the API's `meta.total` and `meta.facets`, so the UI works out no count itself.
Names come from the reference lists and from `GET /v1/organisations` and `GET /v1/delivery-groups`, which are read to
the end of their pages. All are kept for 5 minutes and shared by every user.

### Data asset

`/data-assets/{identifier}` shows one published or deprecated data asset with its distributions. The identifier is checked
against `^DA[1-9A-HJKM-Z]{5}$` by the route (`dataAssetIdentifierSchema`) before anything else, and anything else is
"Page not found" with no API call. The page makes one call, `GET /v1/data-assets/{identifier}` with `include` for
everything it shows (never `approvedBy`). Only when that succeeds, and the data asset is published or deprecated, does
it read the 13 reference lists it names things from and the organisations (kept for 5 minutes, so most visits make no
call for them), so a draft, an unknown identifier or a failure costs one call.

- **Who sees it.** Anyone signed in, for published and deprecated data assets only. A draft or retired data asset is
  "Page not found", even for its managers, who use the preview (a later pull request). So are `NOT_FOUND`, `FORBIDDEN`
  and a data asset with no publication state. "Manage this data asset" shows only when the API says
  `meta.permissions.canManage` is true.
- **Names, never codes.** A code a list can't name leaves its row out. A date that isn't a real date leaves its row out.
- **People.** The current Data Owner and Data Stewards show with name, organisation and email address (a `mailto:` link with
  each part encoded), and the creator and last reviewer by name only. "Current" is worked out from each responsibility's
  dates in London time, because a manager's answer also holds previous, future and withdrawn ones. When the API's
  `meta.directoryStatus` is `unavailable` the page says "Name not available", and for `notFound` "No longer in Microsoft
  Entra ID". The page keeps no copy of any name or email address.
- **Addresses.** Only `https` addresses become links. An `http` address, a broker reference and anything else shows as
  text.
- **Related.** Only published and deprecated data assets, and external `https` addresses, however much the API returns.
- **Language.** A keyword in Welsh, Scottish Gaelic or Irish has `lang="cy"`, `lang="gd"` or `lang="ga"`.
- **Custom pieces.** `app-related-items` (the related items aside) and `app-skip-to-results` (search) are built from
  GOV.UK Frontend's helpers in `src/client/stylesheets/components/`.

### Testing the catalogue pages

To test a catalogue page, stub the backend with `stubBackend(catalogueHandlers({ ... }))` from
`test-helpers/catalogue-stubs.js`: it answers every list a catalogue page reads from the pinned contract's examples, and
a test changes only what it cares about. `expectNoAccessibilityViolations` (axe) checks every page state.

## Administration pages

For catalogue administrators only (UI-PAGES.md section 6). "Manage the catalogue" in the navigation, and `/admin`, lead to
them. A data steward or a catalogue user sees "Page not found" on every one, for GET and POST, and a security event is
logged (the API refuses them anyway, [ADR 0005](docs/adr/0005-the-ui-decides-no-permission.md)). A link on `/admin` is
added by the pull request that builds its page.

| Page                 | Address                                               | Plan item | What it does                                                                                               |
| -------------------- | ----------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------- |
| Manage the catalogue | `/admin`                                              | U11       | Links to the administration pages                                                                          |
| Organisations        | `/admin/organisations`                                | U11       | Every organisation by name, 10 to a page                                                                   |
| Add                  | `/admin/organisations/add`                            | U11       | One page for every question                                                                                |
| An organisation      | `/admin/organisations/{organisationId}`               | U11       | A summary list with a Change link for each answer                                                          |
| Change an answer     | `/admin/organisations/{organisationId}/{question}`    | U11       | One question page each: `name`, `abbreviated-name`, `type`, `parent`, `website`, `description`             |
| Delivery groups      | `/admin/delivery-groups`                              | U22       | Every delivery group by name, with its organisation, 10 to a page                                          |
| Add                  | `/admin/delivery-groups/add`                          | U22       | Name, organisation (radios of every organisation) and description on one page                              |
| A delivery group     | `/admin/delivery-groups/{deliveryGroupId}`            | U22       | A summary list with a Change link for the name and the description only                                    |
| Change an answer     | `/admin/delivery-groups/{deliveryGroupId}/{question}` | U22       | One question page each: `name`, `description`. The organisation never changes (S04)                        |
| People               | `/admin/people`                                       | U12       | Registered people with their name, email address and organisation, 10 to a page                            |
| Find a person        | `/admin/people/find`                                  | U12       | The name to search Microsoft Entra ID for, in a POST form                                                  |
| Choose the person    | `/admin/people/find/results`                          | U12       | Up to 25 matches as radios: the name as the label, the email address as the hint                           |
| Organisation         | `/admin/people/register`                              | U12       | Which organisation the person works for; registers them                                                    |
| Person registered    | `/admin/people/registered`                            | U12       | The outcome page (UD23): shown once, straight after registering                                            |
| Reference lists      | `/admin/reference-lists`                              | U23       | The 16 lists, each with its number of values and whether values can be added                               |
| A reference list     | `/admin/reference-lists/{list}`                       | U23       | Every value of the list. `{list}` is the end of the API address, such as `organisation-types`              |
| Add a value          | `/admin/reference-lists/{list}/add`                   | U23       | The code, the name, a description and the list's extra members; only for the 13 lists that take new values |

Code: `src/server/routes/admin/`. What the administration routes share is in `admin-route.js` (`adminOptions`: the
administrator check, which runs before anything in the request is checked, the address's checks, and for a form the form
checks), `admin-save.js` (what every save does at the end), `admin-message.js` (the success message for the next page)
and `admin-form-page.js` (`form.njk`, the page every add and change form uses). The pieces that the manage pages
share are in `src/server/common/helpers/forms/` (see [Manage pages](#manage-pages)). The organisation pages are in `organisations/`: the
questions, their words and their checks are in `organisation-fields.js`. The delivery group pages are in
`delivery-groups/`, built the same way (`delivery-group-fields.js`), and the reference list pages are in
`reference-lists/` (`reference-list-catalogue.js` says which lists there are and which take new values,
`reference-value-fields.js` has the questions and their checks).

- **Forms.** Every POST has the CSRF token. The payload is checked against an allow-list of the page's own fields, each
  text, at most 16 KB in all: anything else (a field the page doesn't have, a field sent twice, a changed form) is the
  problem page with status 400, is logged as a security event, and sends nothing to the API. Then each answer is checked
  with Joi, trimmed, against the length, and for a choice against the list the page offered (the organisation types from
  the reference list, and every organisation, read to the end of its pages). Every problem is found at once and shown
  with the GOV.UK error pattern, status 400 and the answers kept. The API checks everything again, and its field errors
  show on the same fields (`formErrorsFrom`); a code the page didn't expect is the problem page.
- **Changing an organisation or a delivery group.** The page's hidden `revision` field holds the ETag the page was opened at, and the save
  sends it as `If-Match`. On a 412 the page is shown again with the user's answer kept and the new revision: a field
  whose saved value differs says what it is now ("Someone else changed this to … Check your answer, then save it
  again"), and the summary links to it, or to the first field when none differs. A blank optional answer is sent as
  `null`, which removes it.
- **After a save** the cached names of the organisations, or of the delivery groups, are dropped (`dropRecordNames`), so
  the change shows at once on this instance (others within 5 minutes), the success message is kept in the user's server-side session for the next page
  only (never in an address), and the user is redirected with a 303.
- **Reference lists (`reference-lists/`).** `GET /v1/{list}` for the 16 lists, read from the API each time
  (`readReferenceListFresh`), never from the 5-minute memory cache (UD11) that every other page uses, so an
  administrator always sees the latest values; the overview reads all 16 at the same time. The 13 lists that take new values have an "Add a value" page and
  `POST /v1/{list}`; the 3 code lists (update frequencies, relationship types and security classifications) are read
  only, with inset text, and the address of their add page is "Page not found". A test compares each list with the
  pinned contract: whether it takes new values, its JSON:API type and the members of its values. After a value is added
  `dropReferenceList(list)` drops only that list from the shared cache, so the value shows at once on this instance's
  other pages (others within 5 minutes). A code typed in lower case is saved in capitals: only the letters a to z are changed (so a space, a
  symbol or a letter such as "ß" or "é" is refused with "Code must be capital letters, numbers, underscores or
  hyphens", never repaired), then the code is checked against the API's pattern and 50 characters. A vocabulary,
  jurisdiction or licence address is an `https` or `http` address, and shows as a link only when it is `https`
  (UD19). The extra members (vocabulary address, address, media type and version) are optional in the API, so the page
  marks them "(optional)" and never refuses what the API accepts. The API's refusal of a delivery mechanism as a data
  asset type (`DELIVERY_MECHANISM_NOT_A_TYPE`, S08) shows on the code.
- **What a save logs.** A saved delivery group (added or changed) and an added reference value each log one `info` line
  with a fixed message, the ECS `event` fields (`category: database`, `type: change`, the action and `outcome: success`)
  and identifiers only: the record's type and ID, or the list and the code (`logRecordSaved`). Never the name, the
  description or anything else the user typed, and nothing about the user: the API records who made the change. A
  refused or failed save logs no such line.
- **Websites.** The same rule as the API's: an `https` or `http` address with an ASCII host and no spaces or user name. A
  test compares it with the pinned contract. Only `https` addresses are shown as links (UD19).
- **Lists are summary cards, not tables.** A table with 3 or 4 columns ran off a 320 px screen (WCAG 1.4.10, reflow): in a
  headless browser, a frame 320 px wide, the organisations table was 482 px wide and the people table 906 px wide (an
  email address is one long word, and neither `govuk-!-text-break-word` nor fewer columns can shrink a table's
  columns). A GOV.UK summary card for each record stacks its keys and values and breaks long words, with no custom
  styles, and measured 320 px for both lists. The design review (UI-DESIGN-REVIEW.md) allows "a compact summary list"
  for this. Each card's title is the name (a link to the organisation, on the organisations list).
- **Checking the tables at 320 px.** jsdom has no layout, so `npm test` can't check reflow. Do it by hand when a list or
  the stylesheet changes, with a Chromium browser (Microsoft Edge or Chrome; set `BROWSER` if it is not in the usual
  place on macOS):

  ```bash
  npm run build:frontend
  node scripts/check-reflow.mjs
  ```

  It writes the lists with long names and emails (`src/server/routes/admin/reflow-pages.test.js`,
  `src/server/routes/manage/reflow-pages.test.js`, `src/server/routes/manage/publish/reflow-pages.test.js`, `src/server/routes/manage/actions/reflow-pages.test.js`, `src/server/routes/manage/history/reflow-pages.test.js`, `src/server/routes/home/reflow-pages.test.js`,
  `src/server/routes/data-assets/reflow-pages.test.js`, `src/server/routes/cookies/reflow-pages.test.js` and `src/server/routes/auth/reflow-pages.test.js`, which do
  nothing unless `REFLOW_OUT_DIR` is set), shows each in a 320 px wide frame, and fails if the content is wider than the
  frame. If the headless browser itself exits with an error (it sometimes does before it has drawn the page), the script asks it again, up to 3 times, before it fails.
  Result on 8 December 2026: `organisations.html`, `delivery-groups.html`, `delivery-group.html`,
  `delivery-group-form.html`, `people.html`, `reference-lists.html`, `reference-list.html`,
  `reference-code-list.html`, `reference-value-form.html`, `your-data-assets.html`, `create-a-data-asset.html`,
  `overview.html`, `preview.html`, `section-summary.html` and `review-summary.html` each
  measured `content 320 px` in a frame with `room 320 px`: fits. The first version of `your-data-assets.html`, with the
  plan's table of 5 columns, measured `content 571 px`: too wide, so it is a list of summary cards. The question pages
  of U15 (`question-text.html`, `question-character-count.html`, `question-radios.html`, `question-people.html`,
  `question-checkboxes.html`, `question-keywords.html`, `question-date.html`, `question-two-dates.html`,
  `question-number.html`, the pages with errors `question-date-error.html`, `question-two-dates-error.html` and
  `question-keywords-error.html`, and `question-conflict.html` for a change someone else made first), with long names, a
  long unbroken word and a published data asset's warning, each measured `content 320 px` in a frame with
  `room 320 px`: fits. The pages about who is responsible of U16 (`responsibility-summary.html`, with the table of
  previous assignments opened, `responsibility-delivery-group.html`, `responsibility-add-owner.html`,
  `responsibility-add-steward.html`, `responsibility-add-custodian.html`, `responsibility-change-owner.html`,
  `responsibility-end-assignment.html`, `responsibility-end-custodian.html`, `responsibility-withdraw-assignment.html`,
  `responsibility-withdraw-custodian.html` and the pages with errors `responsibility-add-owner-error.html`,
  `responsibility-change-owner-error.html` and `responsibility-withdraw-error.html`), with long names and email addresses
  of 70 characters with no hyphen, each measured `content 320 px`: fits. The first run measured `content 379 px` for the
  pages with person radios (the hint is a flex item that stays as wide as its longest word) and `content 358 px` for the
  summary (the table's columns), so the hint and the table's cells have the class `app-break-anywhere`.
  Measured on 8 December 2026, in the same 320 px frame, for the summary with its table of previous assignments open
  (long names, an email address of 70 characters, an Action column): table cells with the GOV.UK utility
  `govuk-!-text-break-word` measured `content 458 px` (too wide: `overflow-wrap: break-word` doesn't lower a table
  column's smallest width, so the columns stay as wide as their longest words), and with `app-break-anywhere`
  `content 320 px` (fits), so the table keeps `app-break-anywhere`, and so does a radio's hint. The cookies page (its
  table of 3 columns, `cookies.html`, added to the check) measured `content 332 px` with its name cells breaking with
  `govuk-!-text-break-word` only: too wide; with `app-break-anywhere` on every cell it measures `content 320 px`.
  Measured on 8 December 2026 for U17 (the home and search pages, which no earlier pull request had measured, and the
  pages about distributions; the data is in `src/server/routes/home/reflow-pages.test.js`,
  `src/server/routes/data-assets/reflow-pages.test.js` and the manage reflow test): the pages with names that break at a
  hyphen or a space (`home.html`, `search.html`, `search-filtered.html`) measured `content 320 px`: fits. With a name that
  is one word of 70 letters with no break, `home-unbroken.html` measured `content 834 px` (the browse and recently
  updated tables) and `search-unbroken.html` and `search-unbroken-filtered.html` `content 755 px` (a result's heading, the
  filters' labels, the selected filters and the details), and the pages with errors that hold an example address
  (`distributions-addresses-error.html`, `content 415 px`, and `distributions-add-data-service-error.html`, `content 362
px`): too wide. With `govuk-!-text-break-word` on the search result, the filter labels, the selected filters and every
  error summary and message they measured `content 320 px`, but the home tables still measured `content 834 px`, so their
  first cells have `app-break-anywhere` (`content 320 px`). The pages about distributions (`distributions-summary.html`,
  `distributions-add.html`, `distributions-name.html`, `distributions-type.html`, `distributions-access-method.html`,
  `distributions-format.html`, `distributions-authentication.html`, `distributions-licence.html`,
  `distributions-addresses.html`, `distributions-data-service.html`, `distributions-add-data-service.html`,
  `distributions-version-and-size.html`, `distributions-remove.html`, and the pages with errors
  `distributions-addresses-error.html`, `distributions-add-data-service-error.html`,
  `distributions-version-and-size-error.html` and `distributions-remove-error.html`), with long names, addresses of 70
  characters with no break and a published data asset's warning, all measured `content 320 px`: fits.
  Measured on 8 December 2026 for U18 (the pages about the information asset and related resources, with long titles,
  retention periods, addresses and search words of 70 characters with no break, and a published data asset's inset):
  `information-asset-summary.html`, `information-asset-choose.html`, `information-asset-add.html`,
  `information-asset-add-error.html`, `related-summary.html`, `related-add.html`, `related-search.html`,
  `related-search-results.html` (11 results, so "Refine your search"), `related-search-error.html` (more words than
  allowed), `related-web-address.html`, `related-web-address-error.html`, `related-add-error.html` and
  `related-remove-error.html` measured `content 320 px`: fits. Two did not: `related-remove.html` and
  `related-remove-error.html` measured `content 1066 px` and `1086 px` (the question names the related resource, which is
  the page's heading, in a legend that is as wide as its longest word), and `related-search-none.html` measured `content
698 px` (the message holds the words searched for). The GOV.UK utility `govuk-!-text-break-word` on the legend did not
  change the 1,066 px (a legend is a table, which `overflow-wrap: break-word` doesn't narrow, as for a table's cell), so
  a legend that holds text someone supplied has the service's own `app-break-anywhere` (measured `content 320 px`). A
  field opts in with `hasUserText`, which the questions that remove or withdraw something (a distribution, a related
  resource, an assignment or a custodian) set, because they name it; every other legend is words the service wrote and
  is unchanged (the 80 pages were measured again: all `content 320 px`). The message that holds the words searched for has
  the GOV.UK utility (a block of text, `content 320 px`).
  Measured on 8 December 2026 for U19 (check and publish, in `src/server/routes/manage/publish/reflow-pages.test.js`, with
  a title and names of 70 letters and more with no break, email addresses of 70 characters with no hyphen, addresses of
  70 characters, and a check the UI doesn't know whose detail is one word of 70 characters): `publish-outstanding.html`,
  `publish-ready.html` (the cards of every section, and the recommendation), `publish-conflict.html` (the error summary
  above the cards), `publish-refused.html` and `published.html` each measured `content 320 px` in a frame with
  `room 320 px`: fits. They needed no change to the stylesheet: the heading and the actions have
  `govuk-!-text-break-word`, the GOV.UK utility, a summary list wraps its own keys and values, and the summary cards are
  not tables.
  Measured on 9 December 2026 for U24 (the timeout warning in `src/server/routes/auth/reflow-pages.test.js`):
  `timeout-warning.html` (a page for someone who is signed in, with the warning open and its error showing),
  `timed-out.html` and `timed-out-not-saved.html` each measured `content 320 px` in a frame with `room 320 px`: fits.
  The warning was also opened as a modal in Microsoft Edge at 320 px wide (it was 300 px wide, with the page 320 px wide
  and no horizontal scroll in the dialog) and at 1280 px wide.

- **Registering a person (`people/`).** No name or email address is in an address or a log (UD10, threat model T17). The
  name is sent to the UI in a POST form, and from the UI to the API in `POST /v1/directory-users/searches`, which finds at
  most 25 people (the page asks for more of the name when it gets 25). The name must be 2 to 100 characters, in Unicode
  NFC, of the characters the API accepts (a test compares the pattern with the pinned contract). The people found are
  kept in the user's session (`registration-state.js`, see [Personal data](#personal-data)) only until one is chosen,
  which has to be one of them; then only that person's Object ID and name are kept. Opening the page to find someone, or a
  new search, forgets both. The register form carries the chosen person's Object ID in a hidden field, and the save
  registers only if it equals the session's chosen person (otherwise nobody is registered and the user goes back to the
  register page); the Object ID sent to the API is always the session's. Registering sends `POST /v1/people`. `DIRECTORY_UNAVAILABLE` (on the search
  or on registering) is the problem page with "We could not reach Microsoft Entra ID. Nobody has been registered. Try
  again later." and status 503; `PERSON_NOT_IN_DIRECTORY` and `PERSON_ALREADY_REGISTERED` are pages that explain them
  (status 422 and 409, no error summary, because nothing on the form is wrong) and forget the person. The outcome page
  takes its panel title from the session, shows once, and otherwise sends the user to the list.
- **Matches show no organisation.** The directory search gives only a person's Object ID, name and email address
  (`DirectoryUser` in the contract), so the matches have the name and the email address; the organisation is chosen on the
  next page and shown in the list of registered people.
- **Testing.** `createBrowser(server)` in `test-helpers/browser.js` keeps the session and CSRF cookies between requests, as
  a browser does (`get`, `post` and `submit`), and `administratorHandlers` in `test-helpers/admin.js` stubs the backend
  for a signed-in administrator. `captureLogs` records what a server logs, so a test can check no answer is in it.

## Manage pages

For data stewards and catalogue administrators (UI-PAGES.md section 5), under `/manage/data-assets`. "Your data assets" in
the navigation leads to them, and shows as the current page on the list and as the active section on every page below
it. A catalogue user sees "Page not found" on every one, for GET and POST, and a security event is logged (the API refuses
them anyway, [ADR 0005](docs/adr/0005-the-ui-decides-no-permission.md)). Which data assets a user manages is for the API
to say: a page that reads a data asset checks `meta.permissions.canManage` and shows "Page not found" when it isn't true.

| Page                    | Address                                                                              | Plan item | What it does                                                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Your data assets        | `/manage/data-assets`                                                                | U13       | The data assets the user manages, in any state, 10 to a page (`GET /v1/data-assets?filter[managed]=true`)                                                                                  |
| Create                  | `/manage/data-assets/create`                                                         | U13       | Title, description and owning organisation (radios of every organisation, UD24), for the `DataSteward` role only                                                                           |
| Overview                | `/manage/data-assets/{identifier}`                                                   | U14       | The task list, with each task's status from the API's publication checks, and the links to manage the data asset, in every publication state                                               |
| Section summary         | `/manage/data-assets/{identifier}/{section}`                                         | U14       | `about`, `classification`, `status`, `access-and-provenance`, `dates` and `review`: each answer, with a Change link where the user can change it                                           |
| Preview                 | `/manage/data-assets/{identifier}/preview`                                           | U14       | The catalogue's page for the data asset, as catalogue users would see it, with a banner saying it is a preview                                                                             |
| Questions               | `/manage/data-assets/{identifier}/{section}/{question}`                              | U15       | The 19 pages that ask what describes a data asset (`about/title` to `review/frequency`), each saved by `PATCH` with the revision check                                                     |
| Who is responsible      | `/manage/data-assets/{identifier}/responsibility`                                    | U16       | The delivery group, a card each for the data owner, data stewards and data custodians, and the assignments that ended or were withdrawn; the actions for a catalogue administrator (below) |
| Responsibility pages    | `/manage/data-assets/{identifier}/responsibility/…`                                  | U16       | The delivery group question, add a data owner, data steward or data custodian, change the data owner, and end or withdraw an assignment or custodian (below)                               |
| Distributions           | `/manage/data-assets/{identifier}/distributions`                                     | U17       | A card for each distribution, with Change on each row and Remove on the card, a yellow "Incomplete" tag, and "Add a distribution" (not on a deprecated data asset, UQ13) (below)           |
| Distribution pages      | `/manage/data-assets/{identifier}/distributions/…`                                   | U17       | Add a distribution, and its name, type, access method, format, authentication, licence, addresses, data service (and adding one), version and size, and removing it (below)                |
| Information asset       | `/manage/data-assets/{identifier}/information-asset`                                 | U18       | The information asset's name, and the security classification and retention period it gives, with a Change link to choose another (below)                                                  |
| Information asset pages | `/manage/data-assets/{identifier}/information-asset/…`                               | U18       | Choose the information asset (each with its classification and retention period) or add a new one (below)                                                                                  |
| Related resources       | `/manage/data-assets/{identifier}/related-resources`                                 | U18       | Each related resource under how it is related, with a Remove link that names it, and "Add a related resource" (below)                                                                      |
| Related resource pages  | `/manage/data-assets/{identifier}/related-resources/…`                               | U18       | How it is related, the search for a data asset in this catalogue, the web address of one outside it, and removing one (below)                                                              |
| Check and publish       | `/manage/data-assets/{identifier}/publish`                                           | U19       | Every outstanding publication check as an action that links to the page that fixes it, or, when nothing is outstanding, a card for each section and "Publish data asset" (below)           |
| Data asset published    | `/manage/data-assets/{identifier}/published`                                         | U19       | The confirmation: the identifier, what happens next, the contact details and a feedback link. Shown once, straight after publishing (below)                                                |
| Record a review         | `/manage/data-assets/{identifier}/review/record`                                     | U20       | When it was reviewed, who reviewed it, when the next review is due and who approved it (below)                                                                                             |
| Deprecate               | `/manage/data-assets/{identifier}/deprecate`                                         | U20       | Deprecate a published data asset, with a replacement found by a search or none (below)                                                                                                     |
| Retire                  | `/manage/data-assets/{identifier}/retire`                                            | U20       | Retire a data asset, with the date its data was deleted for a published or deprecated one (below)                                                                                          |
| Delete                  | `/manage/data-assets/{identifier}/delete`                                            | U20       | Delete a draft that was never published, after the user confirms (below)                                                                                                                   |
| Outcome pages           | `…/{identifier}/deprecated`, `…/{identifier}/retired`, `/manage/data-assets/deleted` | U20       | What deprecating, retiring and deleting end on: a panel, what happens next, the contact details and a feedback link. Each shown once, straight after the action (below)                    |
| Change history          | `/manage/data-assets/{identifier}/history`                                           | U21       | Every material change and action, newest first, 10 to a page: when, what changed with old and new values, and who made it, "[name], [role]" (below)                                        |

Code: `src/server/routes/manage/`. How it is organised, so a later pull request adds to it:

- `manage-pages.js`: **the registry of manage pages that aren't section summaries.** A link to a manage page is shown
  only when its page is built, so nothing links to "Page not found" while the question pages, responsibility,
  distributions, publishing and history are built one pull request at a time. Each entry is an address after the manage
  address and a flag `isBuilt`; the pull request that builds a page switches its flag on and registers its route.
  `linkToPage(identifier, path, pages, sectionTable, params)` gives the address, or `null` when it isn't built (for a page
  or a section summary; a part of the path in braces, such as `{assignmentId}`, is an ID in the data asset, which
  `params` gives and which must be a UUID), and
  every page that links to another manage page asks it (the overview's tasks and links, the Change links, the links to
  missing answers, the "Record a review" button). A test fails if a built page or section has no route, if one that
  isn't built has one, or if a route is in neither list.
- `manage-sections.js`: **the one table of sections.** Each of the 10 sections of the task list has its title, group,
  whether it is optional, the publication checks' members that belong to it, what shows it has been started, `isBuilt`
  and, for a built one, its `summary`: what to include, which lists to name codes from, and the function that builds its
  rows. The overview, the section summaries and (from U19) check and publish use it, so a new section summary is one
  edit: give its entry a `summary` and set `isBuilt`. A section whose summary isn't a list of rows (who is responsible)
  gives its own `template` and `buildPage`, and `loadMore` for what it reads besides the data asset. A test fails if
  `isBuilt` and `summary` disagree.
- `overview/`: `task-list.js` works out each status (UD20), `overview-view.js` and `overview-actions.js` build what
  `overview.njk` shows.
- `sections/`: `describe-rows.js` and `dates-review-rows.js` build the rows, `answer-rows.js` makes a row with its Change
  link (or its link to a missing answer; every row with a question has its hidden text written out), `section-view.js`
  builds the page and the warning, and `section-controller.js` makes a route for each section that is built.
- `preview/`: the preview is the catalogue page's own rendering (`data-assets/data-asset-page.js` reads and builds it for
  both), so the two can't differ.
- `questions/`: the question pages of U15 (below). `definitions/` has one definition for each page, in a file for each
  group (`about-questions.js`, `classification-questions.js`, `status-questions.js`, `access-questions.js`,
  `dates-questions.js` and `review-questions.js`), and `question-helpers.js` has the words they share.
  `fields/` has one file for each kind of question (`text-field.js`, `choice-field.js`, `date-field.js`,
  `keywords-field.js` and `frequency-field.js`, with `date-answer.js` reading a typed date), all with the same functions
  (listed in `field-kinds.js`). `question-routes.js` makes the GET and POST of a definition, and the rest is what it
  uses: `question-context.js` (reads the data asset and its revision, and what the questions offer),
  `question-answers.js` (the form's rules, the answers, the document to send, where the API's errors are shown),
  `question-view.js`, `question-notice.js` (the warning or inset), `question-address.js` (where it leads) and
  `question-failures.js` (the retired and "must stay complete" refusals, and a change someone else made first). The
  reasons are in [ADR 0008](docs/adr/0008-question-pages-are-definitions.md).
- `responsibility/`: the pages about who is responsible (U16, below), built on the question pages. One file for each
  group of definitions (`delivery-group-question.js`, `add-questions.js`, `change-data-owner-question.js` and
  `item-questions.js`, listed by `responsibility-questions.js`), the words and addresses they share
  (`responsibility-words.js`), the lookups for the assignment, custodian or data owner a page is about
  (`responsibility-items.js`), and the summary (`responsibility-records.js`, `responsibility-cards.js`,
  `responsibility-view.js` and `summary.njk`). [ADR 0009](docs/adr/0009-question-pages-can-save-inside-the-data-asset.md)
  says what U16 added to the question pages.
- `distributions/`: the pages about distributions (U17, below), built on the question pages. `distribution-page.js` makes
  a page about one distribution from a slug (its address, its caption, its saved answers and its `PATCH`);
  `name-and-choice-questions.js` and `detail-questions.js` have the definitions, listed by `distribution-questions.js`;
  `distribution-steps.js` says which page comes before and after each while adding; `distribution-items.js` finds the
  distribution an address names; `distribution-words.js` has the codes, the limit and the addresses; and the summary is
  `distribution-cards.js`, `distribution-view.js` and `summary.njk`.
  [ADR 0010](docs/adr/0010-a-question-page-can-be-a-step-of-several.md) says what U17 added to the question pages.
- `information-asset/`: the pages about the information asset (U18, below), built on the question pages.
  `information-asset-questions.js` has the 2 definitions (choosing one, which leads on to adding one),
  `information-asset-link.js` links the data asset to the one that was added and says so when someone else changed the data
  asset meanwhile (built on `questions/link-after-adding.js`, which the data service page uses too),
  `information-asset-rows.js` has the summary's rows, and `information-asset-words.js` the addresses and codes.
- `related-resources/`: the pages about related resources (U18, below), built on the question pages.
  `related-add-questions.js` has the 3 pages that add one, `related-remove-question.js` the one that removes one, listed by
  `related-questions.js`; `related-search.js` is the search for a data asset; `related-state.js` keeps the first page's
  answers in the session; `related-target.js` says what a related resource is called; `related-words.js` has the codes, the
  limit and the addresses; and the summary is `related-view.js` and `summary.njk`.
  [ADR 0011](docs/adr/0011-a-question-page-can-search-and-keep-its-answers.md) says what U18 added to the question pages.
- `publish/`: check and publish and its confirmation (U19, below). `publication-actions.js` is the table that turns each
  publication check into an action and the page that fixes it (UI-PAGES.md section 3.3); `check-cards.js` builds a card for
  each section for "Check before you publish"; `publish-view.js` and `publish.njk` build the page; `publish-controller.js`
  has the GET and the POST; `publish-state.js` keeps, in the server-side session, that the user has just published a data
  asset; and `published-controller.js` and `published.njk` are the confirmation. `sections/read-managed-data-asset.js` is
  the read that the section summaries and this page share, so access is checked in one way.
- `actions/`: recording a review, deprecating, retiring and deleting (U20, below), built on the question pages.
  `review-question.js`, `deprecate-question.js`, `retire-question.js` and `delete-question.js` are the definitions, listed
  by `action-questions.js`; `action-refusals.js` has the pages that explain a refusal; `outcome-state.js` keeps, in the
  server-side session, what the user has just done; and `outcome-controllers.js` and `outcome.njk` are the pages that end
  each action. [ADR 0012](docs/adr/0012-actions-are-question-pages-that-end-on-an-outcome-page.md) says what U20 added to
  the question pages.
- `history/`: the change history (U21, below). `history-controller.js` has the GET, `history-view.js` and `history.njk`
  build the page, and `change-words.js` writes each entry's sentences, its values and who made it.
  [ADR 0013](docs/adr/0013-the-change-history-shows-what-the-api-sends.md) says why.
- `src/server/common/content/material-members.js`: the members that are material (UD15), which only decide the wording of
  a warning. A test compares them with the `x-material` members in the pinned contract.
- `manage-route.js`: `managerOptions`, `dataAssetOptions` (also checks the identifier), `assignRolesOptions` and
  `createOptions` give a route its "who may use it" check (`requireManager`, `requireAdministrator` or
  `requireDataSteward`), its address and form checks and a bounded form size. `assertCanManage` and `assertCanAssignRoles`
  check the data asset's `meta.permissions`.
  They are built on `restrictedRouteOptions` in `src/server/common/helpers/route-options.js`, which the administration
  pages use too. A test fails if any route under `/manage/data-assets` has neither check.
- `manage-paths.js`: `manageDataAssetAddress(identifier, ...segments)` builds every address, checking the identifier.
- `manage-message.js`: the one-time message for the next page ("Data asset created. Its identifier is DA11111"), kept in
  the server-side session, never in the address, so a reload or an edited address can't show a false banner.
- `manage-refusal.js` and `refusal.njk`: the pages that explain a refusal (UI-PAGES.md section 5.18).
- `manage-problem.js`: the problem page that says a save may not have been saved (UI-PAGES.md section 3.1).
- `src/server/common/helpers/data-assets/publication-state-tag.js`: the one map of state tag colours for the whole
  service, used by the manage pages and, through a Nunjucks global, the catalogue pages. Green for Published, yellow for
  Deprecated, and grey for Draft and Retired, never red (the interim decision of 8 December 2026,
  UI-DESIGN-REVIEW.md), until the designer confirms the colours (UQ8).
- `form.njk`: the page every manage form uses, with a back link, the error summary, a caption and heading, the
  questions, the CSRF token and (for a change to a data asset) the revision. The questions are built by the helpers
  that the administration forms share (below).
- `src/server/common/helpers/forms/`: what the administration and the manage forms and lists share. `form-checks.js`
  checks the answers with the page's own words, `form-records.js` reads a record to change it, reads every record of a
  list for the choices and adds one, `field-view.js` turns a question into a GOV.UK component (drawn by
  `partials/form-field.njk`), `list-pages.js` does the 10-to-a-page lists and the redirect, and `api-paths.js` has the API
  addresses more than one area uses. `partials/success-message.njk` draws the success banner. No manage file imports from
  `routes/admin/`, and the other way round.

**Your data assets.** A GOV.UK summary card for each data asset (its title links to the overview; Identifier, State, Last
changed and Next review follow), not the plan's table: the table with the plan's 5 columns measured 571 px wide in a 320
px frame, so it would scroll sideways (WCAG 1.4.10, reflow). The cards fit, like the administration lists (see
[Checking the tables at 320 px](#administration-pages)). "Create a data asset" shows only for the `DataSteward` role, so
an administrator without it sees no button, and someone with both roles sees it.

**Create a data asset.** For the `DataSteward` role only (an administrator without it sees "Page not found", for GET and
POST). A data steward who isn't a registered person yet (no person in `GET /v1/me`) sees "You cannot create a data asset
yet" with status 403, and the page makes no API call; so does one whom the API refuses with `PERSON_NOT_REGISTERED`.
`IDENTIFIERS_EXHAUSTED` is "You cannot create a data asset". `TITLE_NAME_IN_USE` and `UNKNOWN_ORGANISATION` are field
errors. A save the UI can't read the answer to says "Your data asset may not have been created. Check Your data assets
before you try again." On success the user is sent to the new data asset's overview, with the success banner.

**The overview.** `GET /v1/data-assets/{identifier}?include=governanceAssignments` and
`GET /v1/data-assets/{identifier}/publication-checks`, with the names of the publication and lifecycle states. A task is
"Completed" when no outstanding check's `meta.member` belongs to its section (`manage-sections.js` has the members, from
UI-PAGES.md section 3.3), "In progress" when checks are outstanding and the section has some answers, and "Not yet
started" when it has none. An optional section is "Completed" when it has anything in it. "Check and publish" is "Cannot
start yet" until every required section is completed. The overview doesn't ask for `distributions`: the data asset's
relationships hold their IDs, which is all the statuses need. A check whose member the UI doesn't know shows in no
section and is logged with its code and member, so a new backend check never hides. In every publication state it is
"Page not found" unless the API says `meta.permissions.canManage` is true. The actions come from `meta.permissions`
(`canDeprecate`, `canRetire` and `canDelete`), in the order the plan gives for each state. The "draft again" banner and
the other messages are left in the session by the page that saves, and shown once on the page the save leads to
(`manage-message.js`). A data steward is told to ask for a data owner when the draft has no current data owner and the
user can't assign roles (`canAssignRoles`).

**The section summaries.** One route for each section that is built. A row's Change link and a required answer's link to
its question appear only when the question's page is built (the registry), and never for a retired data asset. A
required answer not given yet is a link in the value column with no Change link; an optional one says "Not provided". On
a published data asset the page warns when every answer the user can change is material, or only some are (UD15); a
page with no way to change an answer yet has no warning. The review summary asks for `approvedBy`, which the API gives
only to those who manage the data asset and refuses to anyone else with `INVALID_QUERY_PARAMETER`, which the page shows
as "Page not found" (every other section treats that code as a defect in the UI).

**The preview.** The same page as the catalogue's (UI-PAGES.md section 4.3, the same API call and the same names), for
the data asset's managers in every state, with a notification banner: "This is a preview. Catalogue users cannot see draft
or retired data assets." and "Return to [title]". Related data assets are filtered as there. The catalogue page itself is
still "Page not found" for a draft or retired data asset.

**The question pages (U15, UI-PAGES.md section 5.5).** Each reads `GET /v1/data-assets/{identifier}` (with
`include=keywords` for the keywords) for the saved answer and the revision (the ETag), shows the question as the page's
heading with the data asset's title as the caption, and saves with `PATCH /v1/data-assets/{identifier}` and the revision
the page was opened at as `If-Match` (hidden field `revision`), so a change someone else made first is never lost. Only
the members the page asks are sent. A POST reads the data asset first, so a user who doesn't manage it gets "Page not
found" and a retired one gets "You cannot change [title]" (409); a retired data asset's page is "Page not found" when
opened. What each page does:

- **What saving will do** (UD15, `question-notice.js`). On a published data asset a page whose every answer is material
  warns ("Saving a change will take this data asset out of the catalogue until you publish it again."); a page with both
  kinds names the material ones (`dates/valid`: "Changing your answer to “Valid from” …"); one with none (version,
  period, area, review frequency), and any page of a deprecated data asset, says "Catalogue users will see this change as
  soon as you save it." A draft says nothing. The UI's copy of the material members only chooses these words; the API
  decides, and says so in `meta.returnedToDraft`.
- **The "draft again" banner.** When `meta.returnedToDraft` is true, the page that the save leads to (the section
  summary or the overview) shows "[title] is a draft again. Catalogue users cannot see it until you publish it again."
  once, from the server-side session (`manage-message.js`), never from the address.
- **Returning to "Check before you publish".** `?return=publish` is kept in a hidden field, accepts only that value
  (anything else is "Page not found" for the page, and a changed form for the save) and, after saving, leads to
  `/publish` when that page is built (U19), otherwise to the section summary.
- **Answers.** Text is trimmed and its `\r\n` made `\n`, as the API counts it; a blank optional answer is sent as `null`,
  which removes it. A blank required one, an answer that is too long, and one not in what the page offered (an
  allow-list: the reference list, or every registered person read to the end of its pages, UD24) are errors the page
  words itself, found all at once, with the answers kept. A form with a field the page doesn't have, a list where text is
  expected, or a revision that isn't a whole number is the problem page with status 400 and a security event, and
  nothing is sent.
- **Dates** are typed in the GOV.UK Date input (`date-answer.js`): a month can be a number or a name (`Nov`,
  `November`), and the messages are the Dates pattern's ("Enter [date name]", "[Date name] must include a month",
  "[Date name] must be a real date", "Year must include 4 numbers"), marking only the boxes at fault, or all 3 when each
  is fine but the date isn't (31 April). The summary links to the first box. A date out of order with one on another
  page (`DATE_ORDER`, 422) says which, read from the data asset as it is now (`date-order-messages.js`).
- **Keywords** (`keywords-field.js`): one for each line; blank lines and a repeat in another case are ignored; more than
  30, or one of more than 200 characters, is refused ("Enter 30 keywords or fewer"), and so is an answer of more than
  6,060 characters before it is split. A keyword the data asset already has (by name, ignoring case) keeps its ID and is
  not sent; each new one is found or added with `POST /v1/keywords` (in English, the API's default), 5 at a time, one
  batch after another (the API's limit is 120 a minute), then the IDs, each once, are saved. A keyword the API refuses
  (`/data/attributes/name`) shows its message on the field. A keyword stays in the shared list
  even if the save fails. A form of more than 16 KB is refused by the route (the 12,000 keywords of REG-AC-023).
- **Review frequency** (`frequency-field.js`) ignores spaces, commas and a typed "month" or "months", and refuses what
  isn't a string of digits ("Enter the review frequency as a whole number of months"). A number over 120, however long,
  gets "Review frequency must be 120 months or fewer" without being sent; whether it is at least 1 is for the API,
  whose `REVIEW_FREQUENCY_TOO_LOW` and `REVIEW_FREQUENCY_TOO_HIGH` are shown on the field.
- **API errors.** A field code with a `source.pointer` (including a 404 `UNKNOWN_CODE` or `CHOOSE_REGISTERED_PERSON`) is
  an error on that field, with the page's words; `DEPRECATED_MUST_STAY_COMPLETE`, which names no member of the request,
  is on the page's first question; `RETIRED_IS_READ_ONLY` is the refusal page; `FORBIDDEN` and `NOT_FOUND` are "Page not
  found"; a code the page never causes (`UNKNOWN_MEMBER`, `USE_PUBLISH`, …) is the problem page, logged as a defect.
  A save the UI can't read the answer to says "Your answer may not have been saved. Return to [title] and check it
  before you try again."
- **412.** The page is shown again with status 400, the user's answers kept and the new revision. The data asset is read
  again, and each question whose saved answer differs gets "Someone else changed this to [the saved answer]. Check your
  answer, then save it again" (or "removed this"), with the error summary "Someone else changed this data asset after you
  opened this page" linking to each, or to the first question if none differs. A saved choice is named, not its code,
  and saved keywords in another language are marked with `lang` (WCAG 3.1.2). The wording is for the designer (UQ8).
- **Welsh keywords** (and Scottish Gaelic or Irish) are marked with `lang="cy"` (`gd`, `ga`) wherever they are shown as
  words: on the section summary, the catalogue page and the 412 message. In the keywords box they are text the user
  edits, which a `lang` attribute can't mark word by word.

**Who is responsible (U16, UI-PAGES.md section 5.6).** The summary at `…/responsibility` reads the data asset with
`include=deliveryGroup,governanceAssignments,governanceAssignments.person,custodians,custodians.organisation` and the
names of every organisation (for each person's organisation). It shows the delivery group (with a Change link for any
manager, "None" when there is none), then a summary card each for the data owner, the data stewards and the data
custodians: each person who is responsible today (the date in London) with their organisation, email address (a
`mailto:` link) and "From [date]", or each organisation with "From [date]", and "None added" on an empty card. A
catalogue administrator, when the API's `meta.permissions.canAssignRoles` says so, also gets "End" and "Withdraw" on each
row (hidden text names the person or organisation, so no 2 links are alike), and "Change the data owner" (or "Add a data
owner" when there is no data owner with no end date), "Add a data steward" and "Add a data custodian" on the cards. A
data steward gets no action but the delivery group's, and the inset "Ask a catalogue administrator to change who is
responsible for this data asset." (not on a retired data asset, where nothing changes). A data custodian is recommended
(inset, not on a deprecated or retired data asset or when there is one now). The assignments and custodians that ended,
haven't started or were withdrawn are in a `govukTable` in a `govukDetails`, "Previous and future assignments", with a
caption only screen readers hear and the columns Who, Role and When ("Withdrawn" for a withdrawn one), nothing ever
being lost (CAT-NFR-026). A catalogue administrator also gets an Action column, with "Withdraw" on each row that hasn't
started and wasn't withdrawn, so a future assignment or custodian added by mistake can be withdrawn (BQ13); its hidden
text names who and the role. **An assignment or custodian that has already ended can't be withdrawn, by design:** it held
for a time, so withdrawing it would rewrite the history (CAT-NFR-026), and its pages are "Page not found" (as are those of
one already withdrawn). One added by mistake that is still current is withdrawn from its card; one that has not started,
from the table. A published data asset gets the UD15 warning: "some of these answers", because the delivery
group isn't material and the assignments and custodians are.

**A data asset with no data steward** (LDATSPR-68). The service seeds a starting record as a Draft with no governance
assignments, so only a catalogue administrator can manage it. Nothing in the UI assumes there is a data steward or a data
owner: the overview, this summary ("None added" with "Add a data owner" and "Add a data steward"), "Check before you
publish" (which lists "add a data owner" and "add a data steward" for an administrator) and the public page (which
leaves out a row with no one in it) all work with none, as `no-steward.test.js` checks.

The pages are question pages (ADR 8) with what [ADR 0009](docs/adr/0009-question-pages-can-save-inside-the-data-asset.md)
added. **Delivery group** (`delivery-group`): radios of every delivery group (UD24, read to the end of its pages), each
with its organisation as the hint, then "or" and "None" (which sends no delivery group); a manager may use it. **Add a
data owner, a data steward or a data custodian** (`data-owner/add`, `data-steward/add`, `data-custodian/add`): radios of
every registered person (name as the label, organisation and email address as the hint, UD24) or every organisation, and
the date they began, saved with `POST …/governance-assignments` or `POST …/custodians`. **Change the data owner**
(`change-data-owner`): when the current data owner stops, who the new one is and when they start, with
`POST …/data-owner-changes`; the page is made for the data owner with no end date, and doesn't exist (404, on GET and
POST) without one. **End** and **Withdraw** (`assignments/{assignmentId}/end` and `/withdraw`, `custodians/{custodianId}/end`
and `/withdraw`): one page for each assignment or custodian that hasn't ended or been withdrawn, by its API ID (a UUID,
checked before anything else); the words name the person or organisation and the role ("When does [name] stop being a
data steward?"); `PATCH …/governance-assignments/{id}` or `…/custodians/{id}` with `effectiveToDate` or
`withdrawnFlag: true`. Withdrawing asks "Are you sure you want to withdraw [name] as a data owner?" with inline Yes and
No radios, and a button that names the action ("Withdraw data owner"); "No" sends nothing and goes back to the summary.
Every button names its action ("Add data owner", "Change data owner", "End data steward"), as the design review asks.

Every page but the delivery group is for catalogue administrators only: `requireAdministrator` says "Page not found" to
anyone else, for GET and POST, before anything is read, and `meta.permissions.canAssignRoles` is checked on the data asset
(a retired data asset has its own answers: "Page not found" when opened, "You cannot change [title]" for a save that
arrives after it was retired). `ASK_CATALOGUE_ADMINISTRATOR` from the API is also "Page not found", with a security
event. A saved change is logged (`logRecordSaved`, one `info` line) with a fixed action (`data-owner-added`,
`data-steward-added`, `data-custodian-added`, `data-owner-changed`, `assignment-ended`, `custodian-ended`,
`assignment-withdrawn` or `custodian-withdrawn`) and identifiers only: the record's type and ID and the data asset's
identifier, never a name, an email address or a date. A refusal, and "No" to withdrawing, log nothing. Each change is
material, so a published data asset's page says so (UD15), the API's `meta.returnedToDraft` leaves
the "draft again" banner for the summary, and a 412 shows the page again with the answers kept and the new revision (a
page that adds something has no saved answer to name, so it says "Someone else changed this data asset after you opened
this page" and "Check your answer, then save it again"). The codes the API gives with no member at fault are words of
the page (`pageMessages`): `LIST_FULL` ("A data asset can have up to 200 assignments", or "50 data custodians"),
`DATA_OWNER_OVERLAP`, `ASSIGNMENT_OVERLAP` (naming the person), `CUSTODIAN_ALREADY_FROM_DATE`, and the 3 refusals of a
deprecated data asset (BQ26: `DEPRECATED_NEEDS_DATA_OWNER`, `DEPRECATED_NEEDS_DATA_STEWARD` and
`DEPRECATED_DATA_OWNER_GAP`), which are messages on the page's date or first question, not pages of their own.
`NO_CURRENT_DATA_OWNER` is "Page not found". The limits (200 and 50) are the contract's; a test compares the words. The
wording is for the designer (UQ8) wherever the plan says so.

A person's name and email address in a radio's hint can be one word with nowhere to break, which ran off a 320 px screen
(the creator question had the same fault, hidden because the test's long word had hyphens). The hint has the class
`app-break-anywhere` (`components/_break-anywhere.scss`), and the table's cells have it too, so the pages fit (see the
reflow check above).

**Distributions (U17, UI-PAGES.md section 5.7).** The summary at `…/distributions` reads the data asset with
`include=distributions,distributions.dataService`, the names in the reference lists, and the publication checks. A
`govukSummaryList` card for each distribution, in the API's order, is titled with its name (plain text). When a
publication check is outstanding for it (its `meta.member` is `distributions/<id>/…`, UD20), its first row, "Status",
has a yellow "Incomplete" `govukTag`. **The tag is not in the title:** the summary card puts its title in brackets in the
hidden text of every link, so a tag there would make each link say "Incomplete". A row for
each answer (name, description, type, access method, format with its media type, authentication, licence with its
version, access and download address, the broker address and topic **only for an event stream**, data service, version
and size in bytes) has a "Change" link to its question and "Not provided" for an optional answer left out; a required
answer not given yet is a link to its question in the value column, with no Change link (UI-PAGES.md section 5.4).
**Deviation from the plan:** the plan says "Change" and "Remove" card actions; the card has "Remove" and each row has its
own Change link, as the prototype did (the card's "Change" would have to be one of 5 pages). The summary card adds its
title in brackets to every link's hidden text, so a row's hidden text is the answer ("Change type (Example Movements
API)") and the card's is "Remove distribution (Example Movements API)". An address is a link only when it is `https`
(UD19); an `http` address and every broker address are shown as text. "Add a distribution" is a button for anyone who
may change the data asset, **not on a deprecated data asset** (UQ13: "You cannot add a distribution to a deprecated data
asset."), and a deprecated data asset with only 1 distribution has no Remove, with "…or remove its only distribution."
A retired data asset has no Change, Remove or Add. A published data asset warns (every change is material, UD15). With
none: "There are no distributions for this data asset. You need at least 1 to publish it." (a retired one leaves the
second sentence out).

**Adding takes several pages.** `distributions/add` asks for the name and an optional description and saves them with
`POST …/distributions` (a blank description is left out, because the API takes `null` only to change a record). Then each
page updates the distribution with `PATCH …/distributions/{distributionId}` and goes on to the next: `type`,
`access-method`, `format`, `authentication`, `licence`, `addresses`, `data-service`, `version-and-size`, and back to the
distributions. While adding, each page's **back link goes to the page before** (the name page's goes to the
distributions). The steps are kept in `?adding=yes` and a hidden `adding` field, accepted only on a page that is a step
(`distribution-steps.js`, [ADR 0010](docs/adr/0010-a-question-page-can-be-a-step-of-several.md)); a user who comes from
"Check before you publish" (`?return=publish`) is kept there through all of them and goes back at the end. A user who
changes one answer from the summary goes back to the summary. Each page is about the distribution its address names by
its ID (a UUID, checked before anything else): it is "Page not found", on GET and POST, when that distribution isn't in
this data asset.

- **Type, access method, format, authentication and licence** are radios from the reference lists (the question is the
  heading). A format has its media type as the hint, a licence its version, and "Not applicable" the hint "Use this only
  where normal licensing does not apply"; "None" for authentication is after an "or" divider. Only the one relationship is
  sent. **Broker and topic are only for an event stream, and are cleared when the type stops being one:** the API does
  that (REG-BR-019), so the type page sends only the type, and the addresses page asks for them only when the saved type
  is an event stream, so after the type changes they are gone.
- **Addresses** (`address-field.js`): access and download address, not spell-checked, `https` or `http`; the broker
  address also `amqps`, `amqp`, `mqtts`, `mqtt` or `kafka`. The UI's rules are the API's own (a test compares the broker
  pattern with the contract's), so the UI never refuses what the API accepts. A broker reference with `amqps` is saved and
  shown as text. A blank address removes the old one (`null`). Every address (access, download, broker and a data
  service's endpoint) has the hint "Do not include keys, tokens or passwords in the address", because an address is saved
  and shown to everyone who can see the data asset.
  **A data service's endpoint address is optional** (LDATSPR-68): the label says "Endpoint address (optional)", a blank
  answer sends no `endpointReference` at all (the API takes `null` only to change a record), and a given one is checked as
  before (`https` or `http`, at most 2,048 characters, no credential). No message says it is required. A data service
  with no address is listed by its title alone, with no hint.
  **An address with a credential in it is refused** (all of the address kinds, `hasCredentialParameter`): a parameter in
  its query, or in its fragment when that is written as parameters, named `token`, `access_token`, `key`, `api_key`,
  `apikey`, `sig`, `signature`, `sas`, `password`, `secret` or `code` (any case, ignoring `-` and `_`) gets "Remove keys,
  tokens and passwords from the address". A name that only contains one (`tokenizer`, `keyword`) and a word in the path are
  accepted. The related resource's web address has the same check.
- **Data service** (`data-service`): radios of every data service (100 to a page, following `links.next`, UD24) with its
  endpoint address as the hint (none when it has no address), then "or", "None" (removes it) and "Add a new data
  service", which saves nothing and leads to `add-data-service`. That page adds the data service with
  `POST /v1/data-services` (it has no revision: it is in
  a list of its own) and then links the distribution to it with `PATCH` and the revision the page was opened at
  (`addDataServiceAndLink` in `data-service-link.js`). The data service ID is what the log names
  (`data-service-added`, type `dataServices`). **The first call can't be undone.** If someone else changed the data asset
  meanwhile (412 on the second), the user sees "[title] was added" with "Choose the data service for [name]", a link to the
  question (keeping `?adding=yes` and `?return=publish`), where the new data service is in the list, and it is not added
  again. Any other refusal of the second call is the problem page, and the data service stays in the shared list as a
  keyword does.
- **Version and size** (`bytes-field.js`): the size is a whole number of bytes, and spaces, commas and a typed "bytes"
  are ignored ("2,500 000 bytes" is 2500000); a negative one is "Size cannot be negative", and one over 9,007,199,254,740,991
  (the largest whole number a JSON number holds) gets "Size must be 9,007,199,254,740,991 bytes or fewer" without being
  sent. The label says "Size in bytes (optional)", because screen readers don't read the suffix.
- **Remove** asks "Are you sure you want to remove [name]?" with inline Yes and No and a button that names the action,
  "Remove distribution". "No" sends nothing. "Yes" sends `DELETE …/distributions/{distributionId}` with the revision (200,
  with `meta.returnedToDraft`, not 204). A deprecated data asset that would lose its only distribution
  (`DEPRECATED_MUST_STAY_COMPLETE`) gets the page "You cannot remove [name]", and `DEPRECATED_CANNOT_ADD_DISTRIBUTION`
  "You cannot add a distribution to [title]", each a page that explains the refusal (UI-PAGES.md section 5.18), not an
  error on the form. Other codes are as on every question page: `DISTRIBUTION_NAME_IN_USE` and `LIST_FULL` ("A data asset
  can have up to 50 distributions", the contract's limit) on the name, `UNKNOWN_CODE` and `UNKNOWN_DATA_SERVICE` on the
  question, `INVALID_URI`, `TOO_LONG` and `NEGATIVE_BYTE_SIZE` on their fields, 412 as above.
- **Logging.** A save is logged with `logRecordSaved` (`distribution-added`, `distribution-changed`,
  `distribution-removed` or `data-service-added`) with identifiers only: the distribution's type and ID and the data
  asset's identifier, never a name or an address. After a removal, or any save that sends a published data asset back to
  Draft, the summary shows the "draft again" banner once.

**Information asset (U18, UI-PAGES.md section 5.8, S25).** The summary at `…/information-asset` reads the data asset with
`include=informationAsset` and the security classifications. Its first row, "Information asset", is the name, with a
"Change" link to `information-asset/choose`; the "Security classification" and "Retention period" rows are what the
information asset gives, shown without a link (they are the information asset's to change, not the data asset's). With
none, the first row is a link to choose one ("Select the information asset that governs this data asset"). A published data
asset warns, because the information asset is a material change (UD15), and a retired one has no Change link.

- **Choose** (`information-asset/choose`) asks "Which information asset governs this data asset?" with radios of every
  information asset (100 to a page, following `links.next`, UD24) sorted by name, each with the hint "[classification],
  kept for [retention period]", then "or" and "Add a new information asset". The current one is chosen. Choosing one sends
  `PATCH` with `informationAsset` and the revision; "Add a new information asset" saves nothing and leads to `add`, keeping
  `?return=publish`. `UNKNOWN_INFORMATION_ASSET` and a choice that was not offered have the same message as no choice.
  **With no information asset at all** there is nothing to choose, so a GET of the page goes straight to `add` (a 303 to
  `add?adding=yes`, keeping `?return=publish`), whose back link then goes to the summary; the "or" divider is drawn only
  when something is listed before it (`skipTo`, ADR 0011).
- **Add** (`information-asset/add`) asks for a name (200 characters), a security classification (radios) and how long the
  data is kept (2,000 characters), all needed. It saves in 2 calls: `POST /v1/information-assets` (no revision: it is in a
  list of its own), then `PATCH` of the data asset with the revision the page was opened at (`linkAfterAdding`). `NAME_IN_USE`
  is on the name, `UNKNOWN_CODE` on the classification. **The first call can't be undone:** if someone else changed the data
  asset meanwhile (412 on the second), the user sees "[name] was added" with a link to choose it, and it is not added
  again. The back link goes to the choice. A save is logged (`information-asset-chosen`, `information-asset-added`) with
  identifiers only.

**Related resources (U18, UI-PAGES.md section 5.9, S16).** The summary at `…/related-resources` reads the data asset with
`include=dataAssetRelationships,dataAssetRelationships.target` and the relationship types. Each related resource is a row
of a `govukSummaryList` under an `h2` with how it is related (in the order of the types list), with its description
("Not provided" when there is none) and a "Remove" link with hidden text that names it. A data asset the user can see is
"[title] ([identifier])"; **one the user can't see is its identifier only, as the API gives it (A3)**; an address outside
the catalogue is a link only when it is `https` (UD19), and an `http` one is text. "Add a related resource" is a button for
anyone who may change the data asset; a retired one has no Remove or Add. A related resource is **not a material change**
(the contract doesn't mark it), so a published data asset has no warning on the summary, and the pages that change them
say "Catalogue users will see this change as soon as you save it."

- **Adding takes up to 3 pages.** `related-resources/add` asks "How is it related?" (the API's types, by name) and "Is it in
  this catalogue?" (inline Yes and No), with a "Continue" button because nothing is saved yet. It keeps the answers in the
  server-side session (`related-state.js`: strings, for that data asset only) and leads to `add/data-asset` for Yes or
  `add/web-address` for No. Coming back to it shows the answers. A user with nothing kept (their session ended, or they typed
  the address) is sent back to it with a 303, once the user is known to manage the data asset
  ([ADR 0011](docs/adr/0011-a-question-page-can-search-and-keep-its-answers.md)). A save forgets the answers, and so do 30 minutes (`keptForMilliseconds`, from a time kept with them): after that the
  user starts again at the first page.
- **Search** (`add/data-asset`, `related-search.js`, UD14) follows the GOV.UK search pattern. **Nothing searched yet: only
  the search box** (a secondary "Search" button, a `GET` form on the same address, label "Search for a data asset", hint
  "Enter words from its title or description, or its identifier"). No words, words given more than once or more than 100
  characters: an error on the search box and in the summary, status 400, nothing sent to the API. **No matches:** "No data
  assets match “[words]”. Check the spelling or try other words." and no radios, no description and no button. **Matches:**
  `GET /v1/data-assets?filter[search]=…&page[size]=11`, at most 10 radios (title, identifier as the hint) under the legend
  "Which of these is it?", then "Describe the relationship (optional)" and "Add related resource". **More than 10:** under
  "Refine your search", "Showing the first 10 of [count] matches. Add more words to narrow your search.", above the radios,
  and never an 11th radio. It shows **only data assets the user can see**, because the API's search is the same list as the
  search page's (published and deprecated), and **never the data asset itself** (asked for 11 so dropping it still leaves
  10, and the count leaves it out). **Words that are an identifier** (`^DA[1-9A-HJKM-Z]{5}$`, typed in either case) also
  `GET /v1/data-assets/{identifier}`, because the API's search matches only words in titles, keywords and descriptions: a
  data asset the user can see is offered first, and one they can't see or that doesn't exist is the same 404, so it finds
  nothing and says nothing about whether it exists. The form that saves posts to the same address and sends the same words
  back in a hidden field (`q`), and the choice is checked against that search's results. **The words are in the address
  of the GET only, which the request log never records, and never in the address of a request that changes anything**
  (a test fails if they are in any log entry), and the search is run again on each POST. **A user who has to sign in is
  returned to the page without the words** (`signInWithoutQuery` on the route, `signInAddressFor` in
  `plugins/auth-session.js`), so they are not carried in the sign-in address or its saved state; every other route keeps
  its query, including the search page's (UD10).
- **Web address** (`add/web-address`) asks "What is its web address?", which must be `https` (BQ20; the pattern is the
  contract's, and is compared with it by a test), at most 2,048 characters, not spell-checked, with the hint "For example,
  https://www.example.com/reports – do not include keys, tokens or passwords in the address".
- **Saving** (`POST …/data-asset-relationships` with the type from the first page, the target, and the description when it
  isn't blank, and the revision as `If-Match`) is the same on both pages. `UNKNOWN_DATA_ASSET` ("Select the data asset"),
  `RELATED_TO_ITSELF`, `RELATIONSHIP_ALREADY_RECORDED`, `LIST_FULL` ("A data asset can have up to 100 related resources", the
  contract's limit) and `INVALID_RELATIONSHIP_TARGET` are messages on the first field, whether or not the API names it.
  `UNKNOWN_CODE` (the type has gone since the user chose it) is the page "Choose how it is related again". 412 and a retired
  data asset are as on every question page. A save is logged (`related-resource-added`) with the relationship's ID, never
  an address, a title or a description.
- **Remove** (`related-resources/{relationshipId}/remove`) asks "Are you sure you want to remove [target] from the related
  resources?" with inline Yes and No and a button that names the action, "Remove related resource". "No" sends nothing.
  "Yes" sends `DELETE …/data-asset-relationships/{relationshipId}` with the revision (200, with `meta.returnedToDraft`),
  including a related data asset the user can't see. The ID is a UUID, checked before anything else, and a page for a
  relationship that isn't in the data asset is "Page not found", with a security event that holds no ID.

**Check and publish (U19).** `GET /manage/data-assets/{identifier}/publish` for a draft the user manages and may publish
(`meta.permissions.canPublish`); for anyone else, and for a published, deprecated or retired data asset, it is "Page not
found". The data asset is read first (with its distributions, which name the actions) and the user's right to manage it is
checked before anything else is read. Then `GET …/publication-checks`.

- **Something outstanding:** "You cannot publish [title] yet", "You need to:" and a bulleted list with every outstanding
  check as an action that links to the page that fixes it, then "Return to [title]". No Publish button.
  `publication-actions.js` is the table of UI-PAGES.md section 3.3, by the check's `code` and `member` (never
  `source.pointer`); for a distribution the member is `distributions/<id>/<member>`, and the ID is checked as a UUID before
  it is put in an address. `DATES_CONFLICT` on `acceptanceDate` says the Creation Date is after today when the data asset
  has never been published (it has no Acceptance Date, so today would become it), and after the date it was accepted when it
  has. A `DATES_CONFLICT` on `nextReviewDate` links to `review/record` (U20), the page that records a review. A data steward who can't assign roles is told to ask a catalogue administrator to add a data
  owner or data steward, and linked to the Who is responsible summary. A check with a code or member the UI doesn't know
  shows as its `detail`, escaped, with no link, and is logged as a warning with its code and member as fields of their own
  (the member cut to `[\w/.-]` and 100 characters), never in the message, so it never hides.
- **Ready:** "Check before you publish [title]": a summary card for each section with the rows of its summary
  (`check-cards.js`) and a Change link on each row that returns here after saving (`?return=publish`, which the question
  pages already keep in a hidden field), "A data custodian is recommended. You can still publish without one." when the
  checks recommend one, "Publish the data asset" and the "Publish data asset" button. The cards need everything the
  sections include, so the data asset is read a second time with all of it (`checkInclude`, within the API's 400
  characters), only when nothing is outstanding. Who is responsible, distributions and related resources have rows made for
  this page, and a link to their own summary where people, distributions and resources are changed.
- **Publishing** (`POST` to the same address) carries only the CSRF token and `revision` (the revision the cards were read
  at), which is sent as `If-Match`. The body is `{ "data": { "type": "publications" } }`: **the UI never sends a publication
  state or an Acceptance Date** (the API makes it Published and sets the date, criterion 13). The user's right to manage the
  data asset is checked first, so a POST for someone else's data asset sends nothing. The save is logged
  (`data-asset-published`) with the change history entry's ID and the data asset's identifier only.
- **A publication the API refuses** after the page was shown: a 409 whose errors each name a `member` is the list again
  (read from the publication checks again, status 409; a check the UI doesn't know still counts, because it is the member
  that says so), or, if nothing is outstanding by then, back to the page to publish from; 412 is the page again with the new
  revision and "Someone else changed this data asset after you opened this page" in the error summary, which links to the
  button; `INVALID_STATE_CHANGE` is the refusal page "You cannot publish [title]", "Someone may have changed it since you
  opened the page. It is now [state].". A save the UI can't read the answer to says "Your data asset may not have been
  published. Return to [title] and check it before you try again."
- **The confirmation** (`…/published`) follows the GOV.UK confirmation page pattern: a panel "Data asset published" with
  "Its identifier is [identifier]", "What happens next", links to the data asset in the catalogue, Your data assets and, for
  a data steward, "Create another data asset", the contact details ("If you need help, contact the catalogue team at
  `FEEDBACK_EMAIL`") and "What did you think of this service?". **It shows once, from the server-side session** (the interim
  decision of 8 December 2026): publishing keeps the data asset's identifier and the time in the session, the page takes it,
  and a reload, the Back button, a copied or typed address, another browser, or more than 2 minutes after publishing
  (`shownForMilliseconds`) goes to the overview instead. The data asset is read and
  the user's right to manage it checked first; if it isn't published the page is "Page not found".

**Record a review, deprecate, retire and delete (U20, UI-PAGES.md sections 5.13 to 5.16, 5.18 and 5.19).** Four question
pages like the others, in `actions/`, so each has the revision check (`If-Match`), the 412 page, "Page not found" for
anyone who may not use it and the refusals in one place ([ADR 0012](docs/adr/0012-actions-are-question-pages-that-end-on-an-outcome-page.md)).

- **Record a review** (`…/review/record`, a `PATCH`): "When was it reviewed?" (today, as tested), "Who reviewed it?" (every
  registered person, with their organisation and email address as the hint), "When is the next review due?" and "Who
  approved it? (optional)" with an "or" divider and "Nobody", which is chosen until the user chooses someone. It shows none
  of the last review. A review is not a material change, so a published or deprecated data asset says catalogue users see
  it at once (Q41); if the API says it sent the data asset back to Draft (`meta.returnedToDraft`), the Review summary shows
  the "draft again" banner once. Not for a retired data asset ("Page not found" when opened, "You cannot change [title]" on
  a save).
- **Deprecate** (`…/deprecate`, a `POST` to `/deprecations`) for a published data asset with `canDeprecate`; any other is
  "Page not found" when opened. The replacement is found with the same search as a related resource (ADR 0011): nothing but
  the search box until the user searches, radios of at most 10 results with the legend "Which data asset replaces it?", an
  "or" divider and "No data asset replaces it", "Refine your search" above 10, and an identifier finds its data asset only
  when it is published or deprecated (a draft or retired one the user manages would be `INVALID_REPLACEMENT`). With nothing
  to choose from, a button of its own, "Deprecate without a replacement", sends `replacement: null`. The lifecycle state is
  not changed, and the page links to it.
- **Retire** (`…/retire`, a `POST` to `/retirements`) with `canRetire`: the warning, the optional date "When was the data
  deleted?" for a published or deprecated data asset (none for a draft), and the warning button "Retire data asset". A blank
  date is left out, never sent as `null`.
- **Delete** (`…/delete`, a `DELETE` with `If-Match`, which answers 204) with `canDelete`: "Are you sure you want to delete
  [title]?", inline Yes and No, and the warning button "Delete data asset". "No" returns to the overview.
- **Refusals are pages** (`action-refusals.js`, status 409, no error summary): `INVALID_STATE_CHANGE` ("You cannot
  [deprecate, retire or delete] [title]", "It is now [state]", read again), `PUBLISHED_CANNOT_BE_DELETED` and
  `DRAFT_IS_LINKED` (D42), which lists the title of each data asset that links to the draft that the user can see (read
  5 at a time; one that can't be read for any reason counts as one the user does not manage, never the problem page)
  and "a data asset you do not manage" for each of the others the API counts, at most 20 lines and then
  "and N more", with "Retire [title]" (when the user may) and "Return to [title]". A 412 (`REVISION_MISMATCH`) on deprecate, retire
  or delete is the same page ("You cannot [verb] [title]", "It is now [state]", "Return to [title]"), never the form
  again: those pages have no saved answers to name, so there is nothing to check and send again.
- **Outcome pages** (`outcome-controllers.js`, `outcome.njk`): "This data asset has been deprecated" and "…retired" (the
  title in the panel) at `…/deprecated` and `…/retired`, and "Data asset [identifier] has been deleted" at
  `/manage/data-assets/deleted`, each with "What happens next", links, "If you need help, contact the catalogue team at
  `FEEDBACK_EMAIL`" and "What did you think of this service?". **Each shows once, from the server-side session**
  (`outcome-state.js`, kept for 2 minutes like the confirmation of publishing): the replacement's title is kept for the
  deprecated page, the deleted page's identifier is kept in the session so the address holds nothing, and a reload, the Back
  button, a typed address, another browser or a later visit goes to the overview, or to Your data assets after a delete.
  The deprecated and retired pages are "Page not found" if the data asset isn't in that state. Each save is logged
  (`data-asset-deprecated`, `data-asset-retired`, `data-asset-deleted`, `review-recorded`) with identifiers only.
- **Measured at 320 px** (U20, in `src/server/routes/manage/actions/reflow-pages.test.js`, with a title of 160 characters
  that breaks at hyphens, email addresses and result titles of 70 characters with no break, and a published data asset's
  warning): the 16 pages `review-record.html`, `review-record-error.html`, `deprecate.html`, `deprecate-results.html`
  (11 results), `deprecate-none.html`, `deprecate-error.html`, `deprecate-choose-error.html`, `retire.html`,
  `retire-draft.html`, `retire-error.html`, `delete.html`, `delete-error.html`, `delete-linked.html`, `deprecated.html`,
  `retired.html` and `deleted.html`. All but one measured `content 320 px` with GOV.UK classes only. `deprecated.html`,
  which names a replacement of 70 letters with no break, measured `content 685 px` until its paragraphs had the GOV.UK
  utility `govuk-!-text-break-word`, then `content 320 px`. No new custom class was needed.

**Change history (U21, UI-PAGES.md section 5.17).** `GET /manage/data-assets/{identifier}/history`, for managers in every
state (a catalogue user, someone who doesn't manage the data asset, and an identifier that isn't one are "Page not found";
the page changes nothing, so a POST is "Page not found" too). The data asset is read first and `canManage` checked, and
only then `GET …/changes?page[number]=N`, so the history, which holds people's names, is never asked for on behalf of
someone who doesn't manage the data asset.

- **The page:** `h1` "Change history", the data asset's title as the caption, the tested paragraph "Material changes
  only: …", and a GOV.UK table with the caption "Changes, newest first" and the columns Date and time, Change and Made by,
  10 to a page with GOV.UK pagination. The title is "Change history: [title]", with "(page 1 of 3)" when there is more
  than one page, on the first page too. A page number that isn't one, or is past the last page, goes back to page 1.
- **Date and time** are in London, in GOV.UK style (`src/server/common/helpers/format-date-time.js`): "25 November 2026,
  10:38am", "5pm", "midday", "midnight".
- **Change:** the API's changed members and list items, one line each, in a list when there are several: "Update
  frequency changed from Weekly to Daily", "Valid to date set to 31 March 2027", "Review frequency removed (it was 12)",
  "Keyword Cattle added", "Distribution Movements API removed", and for a changed item "Distribution Movements API:
  Format changed from CSV to JSON". An action says what it was first ("Published", "Deprecated", "Retired"). Each old and
  new value is cut to 100 characters with "…". A member, a role or a kind of change the UI has no words for is said from
  its name, so a new one reads and never breaks the page ([ADR 0013](docs/adr/0013-the-change-history-shows-what-the-api-sends.md)).
- **Made by** is "[name], [role]", such as "Example Steward, data steward". When Microsoft Entra ID could not give the name
  the page says "Name not available" (`unavailable`) or "No longer in Microsoft Entra ID" (`notFound`), with the role.
  A change the service made itself, such as adding a starting record, has the role `SYSTEM`, no name and the directory
  status `notApplicable`, and says "Livestock Data Catalogue (automatic change)": no person, and never "Name not
  available". If such an entry comes with a name, the name is shown ("Example Steward, system"). `notApplicable` goes with
  `SYSTEM` and only with it: an entry with one and not the other fails the response check and the page is the problem page
  (ADR 0013, amended 10 December 2026).
- **No `If-None-Match`.** The plan says to send it when the page refreshes, but the UI keeps no copy of a history between
  requests, so it has nothing to compare with, and a copy of names would be one more place that holds them (ADR 0013).
- **Measured at 320 px** (`src/server/routes/manage/history/reflow-pages.test.js`, with names, values and addresses of 70
  letters with no break, a title of 160 characters and 3 pages): `change-history.html` measured `content 1383 px` with the
  GOV.UK utility `govuk-!-text-break-word` on each cell, and `content 320 px` with the service's own `app-break-anywhere`,
  as the other tables have; `change-history-empty.html` measured `content 320 px`.

**Long words at 320 px.** The home page's 2 browse tables, its table of recently updated data assets and the search page
were measured at 320 px with a name that is one long word (an earlier pull request had not). With names that break at a
hyphen or a space they fit. With a word of 70 letters and no break they did not (home 834 px, search 755 px, and a form's
error summary and message that hold an example address, 415 px). Fixed with GOV.UK means first:
`govuk-!-text-break-word` on a search result's heading, description and details, on each filter's label (a GOV.UK
`label.classes`), on a selected filter and on every error summary and error message of the forms. **A table is the
exception:** the utility doesn't narrow a table's column (the home table was still 834 px), so the first cell of each of
the home page's tables has the service's own `app-break-anywhere`, as the lists on the manage pages do.

**The CSRF token check on restricted pages.** A user who may not use a restricted page (an administration page, or a
manage page) sees "Page not found" for a post with no CSRF token too, not a 403 that would say the page exists. It fails
closed (`plugins/csrf.js`): `restrictedRouteOptions` marks a route as restricted, with the capability it needs
(`plugins.restricted.capability`), and only a marked route skips the token check, and only for a user who lacks that
capability. Every other route asks for the token, whatever its address.

## Local Development

### Setup

Install application dependencies:

```bash
npm install
```

### Git hooks

Install git hooks (optional)

```bash
npm run git:hooks
```

### Development

To run the application in `development` mode run:

```bash
npm run dev
```

### Production

To mimic the application running in `production` mode locally run:

```bash
npm start
```

### Npm scripts

All available Npm scripts can be seen in [package.json](./package.json)
To view them in your command line run:

```bash
npm run
```

`npm test` runs the tests with coverage. It fails if lines, statements, branches or functions drop below 90% (set in
[vitest.config.js](./vitest.config.js)). Tests never listen on the service's real port: they use `server.inject`, or
`PORT=0` when a server must start.

Page tests also run [axe](https://github.com/dequelabs/axe-core) on the rendered HTML, in
[jsdom](https://github.com/jsdom/jsdom), with the WCAG tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`.
Use `expectNoAccessibilityViolations(html)` from [test-helpers/axe.js](./test-helpers/axe.js) for each page and page
state you add. jsdom has no layout, so axe doesn't check colour contrast or reflow: check those, and the keyboard and
screen reader behaviour, by hand.

### Update dependencies

To update dependencies use [npm-check-updates](https://github.com/raineorshine/npm-check-updates):

> The following script is a good start. Check out all the options on
> the [npm-check-updates](https://github.com/raineorshine/npm-check-updates)

```bash
ncu --interactive --format group
```

### Dependency overrides

`package.json` has 2 npm `overrides` entries, so that 2 plugins check their own options with the same `joi` as the
service. Both use `joi` only for that, when the server starts. Tests in `src/server/plugins/joi-overrides.test.js`
fail if either plugin gets its own copy of `joi` again, and the content security policy test checks the header
doesn't change.

- `hapi-pulse` has `"joi": "$joi"`, which means the `joi` version in this service's `dependencies`. The latest
  `hapi-pulse` release (4.0.0) accepts only `joi` 18.2. Remove the entry when a `hapi-pulse` release accepts the
  `joi` version in `dependencies`.
- `blankie` has `"@hapi/joi": "npm:joi@18.3.2"`, which points the old `@hapi/joi` package at `joi`. The latest
  `blankie` release (5.0.0) still depends on `@hapi/joi`, which has no newer release. Keep the version in the entry
  the same as `joi` in `dependencies`. Remove the entry when a `blankie` release depends on `joi` instead of
  `@hapi/joi`.

When you update `joi`, `hapi-pulse` or `blankie`, update the `blankie` entry to match, run `npm install`, and run the
tests. When you remove an entry, delete it, run `npm install`, check `npm ls joi @hapi/joi` and that the 2 plugins
still start (the server tests do this), and delete its test.

Jira: [LDATSPR-59](https://eaflood.atlassian.net/browse/LDATSPR-59).

### Formatting

#### Windows prettier issue

If you are having issues with formatting of line breaks on Windows update your global git config by running:

```bash
git config --global core.autocrlf false
```

## Docker

### Development image

> [!TIP]
> For Apple Silicon users, you may need to add `--platform linux/amd64` to the `docker run` command to ensure
> compatibility fEx: `docker build --platform=linux/arm64 --no-cache --tag livestock-data-catalogue-ui`

Build:

```bash
docker build --target development --no-cache --tag livestock-data-catalogue-ui:development .
```

Run:

```bash
docker run -p 3000:3000 livestock-data-catalogue-ui:development
```

### Production image

Build:

```bash
docker build --no-cache --tag livestock-data-catalogue-ui .
```

Run:

```bash
docker run -p 3000:3000 livestock-data-catalogue-ui
```

### Docker Compose

A local environment with:

- Floci (replacing Localstack) for AWS services (S3, SQS)
- Redis
- MongoDB
- This service.
- A commented out backend example.

```bash
docker compose up --build -d
```

### Dependabot

We have added an example dependabot configuration file to the repository. You can enable it by renaming
the [.github/example.dependabot.yml](.github/example.dependabot.yml) to `.github/dependabot.yml`

### SonarCloud

SonarCloud analyses pull requests from this repository and every push to
`main`. See the
[project dashboard](https://sonarcloud.io/summary/new_code?id=DEFRA_livestock-data-catalogue-ui).

## Licence

THIS INFORMATION IS LICENSED UNDER THE CONDITIONS OF THE OPEN GOVERNMENT LICENCE found at:

<http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3>

The following attribution statement MUST be cited in your products and applications when using this information.

> Contains public sector information licensed under the Open Government license v3

### About the licence

The Open Government Licence (OGL) was developed by the Controller of Her Majesty's Stationery Office (HMSO) to enable
information providers in the public sector to license the use and re-use of their information under a common open
licence.

It is designed to encourage use and re-use of information freely and flexibly, with only a few conditions.
