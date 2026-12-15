# livestock-data-catalogue-ui

[![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_livestock-data-catalogue-ui&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=DEFRA_livestock-data-catalogue-ui)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_livestock-data-catalogue-ui&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=DEFRA_livestock-data-catalogue-ui)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_livestock-data-catalogue-ui&metric=coverage)](https://sonarcloud.io/summary/new_code?id=DEFRA_livestock-data-catalogue-ui)

The Livestock Data Catalogue is a Defra service that records and publishes information about livestock data assets: what
data Defra holds, who is responsible for it, and how to get it.

This repository is the web user interface. It is a Node.js service built with Hapi, Nunjucks, GOV.UK Frontend and Vite.
It is styled with the GOV.UK Design System and uses Defra branding.

The UI holds no catalogue data. It calls the
[livestock-data-catalogue-backend](https://github.com/DEFRA/livestock-data-catalogue-backend) API for everything it
shows and saves. The backend owns the data and checks every request again.

The service runs on Defra's Core Delivery Platform (CDP).

- [Prerequisites](#prerequisites)
- [Set-up](#set-up)
- [Running locally](#running-locally)
- [Testing](#testing)
- [Configuration](#configuration)
- [What the service does](#what-the-service-does)
- [Security and personal data](#security-and-personal-data)
- [Docker](#docker)
- [Dependabot and SonarQube Cloud](#dependabot-and-sonarqube-cloud)
- [Branching and contributing](#branching-and-contributing)
- [Licence](#licence)

## Prerequisites

- Node.js 24 or later. The exact version is in [.nvmrc](./.nvmrc). Use
  [nvm](https://github.com/nvm-sh/nvm) to install it.
- npm, which comes with Node.js.
- [Docker](https://docs.docker.com/get-docker/) and Docker Compose, to run the images or the local environment.
- A running backend, if you want to see real data. See
  [Running against the backend](#running-against-the-backend).
- A Chromium browser (Chrome or Edge), only for the reflow check described in [Testing](#testing).

## Set-up

1. Use the right version of Node.js:

   ```bash
   nvm use
   ```

2. Install the dependencies:

   ```bash
   npm install
   ```

3. Install the Git hooks. The pre-commit hook runs the dependency audit, the format check, the linter and the tests:

   ```bash
   npm run setup:husky
   ```

4. Copy `.env.example` to `.env`:

   ```bash
   cp .env.example .env
   ```

   `.env.example` sets `ENVIRONMENT=local`. Add other variables from the [Configuration](#configuration) table only when
   you need them. Use placeholders. Never put real secrets or real IDs in `.env` or `.env.example`.

## Running locally

### Development server

```bash
npm run dev
```

This starts the service on <http://localhost:3000> with `ENVIRONMENT=local`. It reloads when you change a file under
`src/server` or `src/config`, and it serves the front-end assets through the Vite development server.

Other scripts:

- `npm run dev:debug` starts the same server with the Node.js inspector waiting for a debugger.
- `npm start` builds the front end and runs the service in production mode. It refuses to start without the production
  variables in [Configuration](#configuration).
- `npm run` lists every script. They are all in [package.json](./package.json).

The health check is `GET /health`.

### With Docker Compose

```bash
docker compose up --build -d
```

[compose.yml](./compose.yml) starts a local environment:

| Service                    | Port  | Purpose                                                |
| -------------------------- | ----- | ------------------------------------------------------ |
| Floci (AWS services)       | 4566  | Local S3 and SQS, from the CDP template                |
| Redis                      | 6379  | Session cache                                          |
| MongoDB                    | 27017 | For a backend, from the CDP template                   |
| `your-frontend` (this app) | 3000  | The UI, built from the `Dockerfile` in production mode |

The UI container runs with `NODE_ENV=production`, so it starts only with real sign-in settings. See
[Configuration](#configuration). For day-to-day work, use `npm run dev`.

The service block for a backend in `compose.yml` is commented out and is a template, not this service's backend.

### Signing in locally

Every catalogue page needs a signed-in user. There is no local sign-in. The service starts locally and `GET /health`
works, but every other page sends you to Microsoft Entra ID, so you need a real App Registration to complete sign-in. The
support pages (`/cookies`, `/privacy`, `/accessibility-statement`, `/report-a-problem`) open without signing in.

Do not commit real tenant or client IDs. Set them in your own `.env`.

### Running against the backend

The UI calls the backend at `BACKEND_API_URL`, which is `http://localhost:3001` by default.

1. Run the [backend](https://github.com/DEFRA/livestock-data-catalogue-backend) on port 3001. Follow its README.
2. Give the backend and the UI the same Entra ID tenant and App Registration settings. See [Configuration](#configuration).
3. Run `npm run dev`.

When `ENVIRONMENT` is `local`, `BACKEND_API_URL` must be on your machine (`localhost`, `127.0.0.1`, `[::1]` or
`host.docker.internal`). In any other environment it must be the backend's CDP address for that environment.

## Testing

```bash
npm test
```

This runs the tests with Vitest and coverage. The run fails if statements, branches, functions or lines fall below 90%.
The limit is in [vitest.config.js](./vitest.config.js). Coverage is reported in the terminal and in `coverage/`.

`npm run test:watch` re-runs the tests when a file changes.

What the tests cover:

- Page tests call the routes with `server.inject`, so no test listens on a real port.
- Page tests check each page state with [axe](https://github.com/dequelabs/axe-core) in jsdom, using
  `expectNoAccessibilityViolations` from [test-helpers/axe.js](./test-helpers/axe.js).
- Unit tests cover the helpers, the config, the plugins and the client script.
- Tests never call a real backend. They replace `fetch` and answer with the examples in the pinned OpenAPI contract.
  The helpers are in [test-helpers](./test-helpers): `catalogue-api.js` (`stubBackend`), `catalogue-stubs.js`,
  `openapi.js` (`exampleResponse`) and fixtures for each area.

jsdom has no layout, so the tests cannot check colour contrast or reflow. Check those, and keyboard and screen reader
behaviour, by hand. To check that pages fit a 320 px wide screen, build the front end and run the reflow check:

```bash
npm run build:frontend
node scripts/check-reflow.mjs
```

The script needs a Chromium browser. If it cannot find one, set `BROWSER` to the browser's path.

### Lint and format

```bash
npm run lint
npm run format:check
```

- `npm run lint` runs ESLint (neostandard) and Stylelint.
- `npm run lint:js:fix` fixes what ESLint can fix.
- `npm run format` formats the code and Markdown with Prettier.
- `npm run format:check` checks the format without changing files.
- `npm run security-audit` runs `npm audit` for critical vulnerabilities.

On Windows, run `git config --global core.autocrlf false` if Prettier reports line-break problems.

### The backend contract

`contracts/backend/` holds a pinned copy of the backend's OpenAPI document. See
[contracts/backend/README.md](./contracts/backend/README.md) for how it is updated. A test checks its checksum, and
others fail when an endpoint, header or example the UI uses changes.

## Configuration

The service reads its settings from environment variables, through the convict schema in
[src/config/config.js](./src/config/config.js). The schema rejects unknown settings and invalid values.

Never commit real values, IDs or secrets. Use placeholders in `.env`, `.env.example` and the docs.

### Environment variables

"In production" means the service refuses to start without the variable when `NODE_ENV` is `production`. CDP sets
`NODE_ENV=production` in every CDP environment.

| Name                                  | Purpose                                                                                                                                     | Default                                              | Required      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------- |
| `ENVIRONMENT`                         | The environment: `local`, or a CDP environment such as `dev`. CDP sets it. The service refuses to start without it.                         | None. `npm run dev` and `compose.yml` set it         | Always        |
| `NODE_ENV`                            | Chooses the production defaults. Use `production` when deployed                                                                             | Unset                                                | In CDP        |
| `HOST`                                | The IP address to bind                                                                                                                      | `0.0.0.0`                                            | No            |
| `PORT`                                | The port to bind                                                                                                                            | `3000`                                               | No            |
| `SERVICE_VERSION`                     | The service version. CDP injects it into the container                                                                                      | None                                                 | No            |
| `ASSET_PATH`                          | The path the static assets are served from                                                                                                  | `/public`                                            | No            |
| `STATIC_CACHE_TIMEOUT`                | How long browsers cache static files, in milliseconds                                                                                       | 1 week                                               | No            |
| `FEEDBACK_EMAIL`                      | The team mailbox for feedback and problem reports, shown on the support pages. Never a person's address                                     | A placeholder address locally; none in production    | In production |
| `APP_BASE_URL`                        | The public address of this service, used to build the sign-in callback and signed-out addresses. Must use `https://` in production          | `http://localhost:3000` locally; none in production  | In production |
| `BACKEND_API_URL`                     | The backend's address. Outside `local` it must be the backend's CDP address for the environment                                             | `http://localhost:3001` locally; none in production  | In production |
| `BACKEND_API_TIMEOUT_MILLISECONDS`    | How long to wait for each backend call, in milliseconds, from 1 to 60000                                                                    | `5000`                                               | No            |
| `REFERENCE_DATA_CACHE_SECONDS`        | How long reference lists and organisation and delivery group names stay in each instance's memory, in seconds, from 1 to 3600               | `300`                                                | No            |
| `USER_PERMISSIONS_CACHE_SECONDS`      | How long a user's catalogue roles stay in their server-side session, in seconds, from 1 to 3600                                             | `300`                                                | No            |
| `ENTRA_TENANT_ID`                     | The Microsoft Entra ID tenant (directory) ID                                                                                                | Placeholder GUID locally; none in production         | In production |
| `ENTRA_CLIENT_ID`                     | The application (client) ID of this service's own App Registration                                                                          | Placeholder GUID locally; none in production         | In production |
| `ENTRA_API_CLIENT_ID`                 | The application (client) ID of the backend API's App Registration, which exposes the API scope                                              | Placeholder GUID locally; none in production         | In production |
| `ENTRA_API_SCOPE`                     | The name of the API scope the backend's App Registration exposes                                                                            | `access_as_user`                                     | No            |
| `ENTRA_RESPONSE_MODE`                 | How Entra ID returns the sign-in response: `form_post` or `query`                                                                           | `form_post` in production, `query` locally           | No            |
| `ENTRA_TOKEN_PROVIDER`                | Where the federated credential token comes from: `web-identity` or `mock`. Production refuses `mock`                                        | `web-identity` in production, `mock` locally         | No            |
| `ENTRA_FEDERATED_CREDENTIAL_AUDIENCE` | The audience of the AWS STS web identity token. Must match the federated credential on the App Registration                                 | `api://AzureADTokenExchange`                         | No            |
| `ENTRA_STATE_COOKIE_SECURE`           | Send the sign-in state cookie only over HTTPS. Production refuses `false`                                                                   | `true` in production, `false` locally                | No            |
| `ENTRA_STATE_COOKIE_SAME_SITE`        | The SameSite setting of the sign-in state cookie: `None` or `Lax`                                                                           | `None` in production, `Lax` locally                  | No            |
| `SIGN_IN_STATE_TTL`                   | How long the state kept before sign-in lasts, in milliseconds. A whole number of seconds above 0, at most 1 hour                            | 10 minutes                                           | No            |
| `SESSION_COOKIE_PASSWORD`             | **Secret.** Encrypts the session, sign-in and sign-in state cookies. At least 32 characters                                                 | A development-only value locally; none in production | In production |
| `SESSION_COOKIE_SECURE`               | Send the session cookie only over HTTPS. Production refuses `false`                                                                         | `true` in production, `false` locally                | No            |
| `SESSION_COOKIE_TTL`                  | How long the session cookie lasts after the user's last request, in milliseconds                                                            | 4 hours                                              | No            |
| `SESSION_CACHE_TTL`                   | How long a session stays in the cache after the user's last accepted request, in milliseconds                                               | 4 hours                                              | No            |
| `SESSION_ABSOLUTE_TTL`                | How long a session lasts after sign-in, however active the user is, in milliseconds. At most 21 hours                                       | 21 hours                                             | No            |
| `SESSION_WARNING_SECONDS`             | How long before the idle limit the timeout warning opens, in seconds, from 20 to 600. Must be at least a minute shorter than the idle limit | `120`                                                | No            |
| `SESSION_CACHE_ENGINE`                | Where sessions are cached: `redis` or `memory`. `memory` is not suitable for production                                                     | `redis` in production, `memory` locally              | No            |
| `SESSION_CACHE_NAME`                  | The name of the server-side session cache                                                                                                   | `session`                                            | No            |
| `REDIS_HOST`                          | The Redis host                                                                                                                              | `127.0.0.1`                                          | No            |
| `REDIS_USERNAME`                      | The Redis username                                                                                                                          | Empty                                                | No            |
| `REDIS_PASSWORD`                      | **Secret.** The Redis password. Set it in the CDP Portal where Redis needs one                                                              | Empty                                                | No            |
| `REDIS_KEY_PREFIX`                    | The prefix for this service's Redis keys                                                                                                    | `livestock-data-catalogue-ui:`                       | No            |
| `USE_SINGLE_INSTANCE_CACHE`           | Connect to a single Redis instance instead of a cluster                                                                                     | `false` in production, `true` locally                | No            |
| `REDIS_TLS`                           | Connect to Redis using TLS                                                                                                                  | `true` in production, `false` locally                | No            |
| `ENABLE_SECURE_CONTEXT`               | The CDP template's secure context setting. Only the config schema reads it                                                                  | `true` in production, `false` locally                | No            |
| `TRACING_HEADER`                      | The request ID header to pass on to the backend                                                                                             | `x-cdp-request-id`                                   | No            |
| `LOG_ENABLED`                         | Turn logging on or off                                                                                                                      | `true` (`false` when `NODE_ENV` is `test`)           | No            |
| `LOG_LEVEL`                           | The logging level: `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`                                                           | `info`                                               | No            |
| `LOG_FORMAT`                          | The log format: `ecs` or `pino-pretty`                                                                                                      | `ecs` in production, `pino-pretty` locally           | No            |
| `LOG_REDACT`                          | The log paths to redact. Do not set it in a CDP environment                                                                                 | Headers that can hold personal data in production    | No            |
| `HTTP_PROXY`                          | The HTTP proxy address. Only the config schema reads it                                                                                     | None                                                 | No            |
| `BROWSER`                             | The path to a Chromium browser. Read only by `scripts/check-reflow.mjs`                                                                     | The first browser the script finds                   | No            |

### Start-up checks

The service refuses to start, and names the variable but never its value, when a setting is wrong:

- `ENVIRONMENT` is missing.
- `ENVIRONMENT` is not `local`, and `NODE_ENV` is not `production`, logging is off, `LOG_LEVEL` is not `warn`, `info`,
  `debug` or `trace`, `LOG_FORMAT` is not `ecs`, or `LOG_REDACT` is set.
- `ENVIRONMENT` is not `local`, and `BACKEND_API_URL` is not the backend's CDP address for that environment.
- `NODE_ENV` is `production`, and a required variable is missing, `APP_BASE_URL` does not use `https://`,
  `ENTRA_TOKEN_PROVIDER` is `mock`, `FEEDBACK_EMAIL` is the placeholder address, or a cookie is not secure.
- A time setting is outside its limits.

### CDP configuration

- Set `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_API_CLIENT_ID`, `APP_BASE_URL`, `BACKEND_API_URL` and `FEEDBACK_EMAIL`
  for each environment in `cdp-app-config`. They are not secrets.
- Set `SESSION_COOKIE_PASSWORD` as a secret for each environment in the CDP Portal (Secrets tab) before you deploy. Set
  `REDIS_PASSWORD` the same way if Redis needs one.
- Do not set `ENVIRONMENT` in `cdp-app-config`. CDP sets it.
- Ask for a federated credential on the App Registration for each environment, as in
  [CDP's App Registration guide](https://github.com/DEFRA/cdp-documentation/blob/main/how-to/federated-credentials/web-identity-app-reg.md).
  The service has no client secret.

### App Registrations

There are two, as in the backend's README:

- This service's, which signs users in (`ENTRA_CLIENT_ID`). It needs the redirect URIs `<APP_BASE_URL>/auth/callback` and
  `<APP_BASE_URL>/auth/signed-out`, permission for the backend's API scope, and the Microsoft Graph `openid`, `profile`,
  `email`, `offline_access` and `User.Read` delegated permissions, all with admin consent.
- The backend API's, which exposes the API scope and holds the app roles (`ENTRA_API_CLIENT_ID`).

Use "Assignment required" on the Enterprise Application, so only assigned staff can sign in. The backend's
`ENTRA_ALLOWED_CLIENT_IDS` holds the same value as this service's `ENTRA_CLIENT_ID`.

## What the service does

### Pages

Every page needs a signed-in user, apart from the support pages and the sign-in and sign-out pages. The navigation shows
only the links the user's roles allow.

- **Catalogue** (any signed-in user): the home page `/`, with search and browse; search at `/data-assets`; and a
  published or deprecated data asset at `/data-assets/{identifier}`.
- **Manage** (data stewards and administrators), under `/manage/data-assets`: your data assets, create a data asset, the
  overview with a task list, and a preview. Each section of a data asset has a summary and question pages: about the
  data asset, categories and keywords, dates and coverage, who is responsible, distributions, the information asset,
  related resources and review. There are also pages to check and publish, deprecate, retire, delete and see the change
  history. Only data stewards can create a data asset.
- **Administration** (catalogue administrators), under `/admin`: organisations, delivery groups, people (found in
  Microsoft Entra ID and registered) and the reference lists.
- **Support pages** (open to everyone): `/report-a-problem`, `/accessibility-statement`, `/cookies` and `/privacy`.
- **Sign-in and sign-out**: under `/auth`. A warning opens before a session times out, and `/auth/timed-out` explains
  what happened.
- **Errors**: "Page not found" and "Sorry, there is a problem with the service", which show no technical detail.

Pages that a user may not use show "Page not found". Routes are in `src/server/routes/`, one folder for each group above.

### How the UI calls the backend

- Every page reads and writes through one server-side client in `src/server/common/helpers/catalogue-api/`, available as
  `request.catalogueApi`. Browsers never call the backend.
- The client sends the signed-in user's own access token and checks each response against a Joi schema.
- `GET /v1/me` tells the UI which roles the user has. The UI uses it to choose what to show. The backend decides what the
  user may do and checks every request.
- A change sends the revision the user's page was opened at, so someone else's change is never overwritten.
- When a call fails, the UI shows the page that fits the error code. Error codes and their meaning are in the
  [OpenAPI contract](./contracts/backend/openapi.yaml).

### Branding and layout

The service is not on GOV.UK, so it follows
[Defra's branding guidance](https://digital.defra.gov.uk/design/branding) and GOV.UK Frontend's
[guidance on using it without GOV.UK branding](https://frontend.design-system.service.gov.uk/using-govuk-frontend-without-govuk-branding/).
Every page extends `src/server/common/templates/layouts/page.njk`, which has the generic header with the Defra logo, the
service navigation, the phase banner and the service's own footer.

### Dependency overrides

`package.json` has two npm `overrides` entries, so that two plugins use the same `joi` as the service:

- `hapi-pulse` has `"joi": "$joi"`, which means the version in this service's `dependencies`. The installed `hapi-pulse`
  accepts only `joi` 18.2.
- `blankie` has `"@hapi/joi": "npm:joi@18.3.2"`, which points the old `@hapi/joi` package at `joi`. Keep that version the
  same as `joi` in `dependencies`.

Tests in `src/server/plugins/joi-overrides.test.js` fail if either plugin gets its own copy of `joi`. When you update
`joi`, `hapi-pulse` or `blankie`, update the `blankie` entry, run `npm install` and run the tests. Remove an entry when
the plugin no longer needs it, and delete its test.

## Security and personal data

- Users sign in with Microsoft Entra ID, with the authorisation code flow and PKCE. The service has no client secret.
- The backend validates the user's access token. The token stays on the server and never goes to the browser.
- The UI shows or hides links by role, and the backend checks the user's role on every request.
- Forms are protected against cross-site request forgery, and every answer is checked on the server.
- In CDP environments the service writes ECS JSON logs, with no tokens, names, email addresses or search words in them.
- It uses essential cookies only, so there is no cookie banner.
- Pages are sent with `Cache-Control: no-store`, so browsers do not keep them.

Personal data the service handles:

- **Signed-in users.** Their Entra ID object ID, name, email address and tokens are kept in the server-side session
  cache (Redis) while they are signed in. They are removed when the user signs out or the session ends.
- **People shown on data assets.** Names, organisations and email addresses of data owners, data stewards and others come
  from the backend, which reads them from Microsoft Entra ID. The UI keeps no copy.
- **Registering a person.** An administrator's search words and the people found are kept in their session only while
  they choose one.
- **Where it goes.** The user's access token goes to the backend only. Nothing goes to analytics or any other third
  party.

The privacy notice at `/privacy` and the cookies page at `/cookies` describe what the service holds. Update them in the
same pull request when you add a cookie or change what the service holds or shows about people.

## Docker

### Development image

> [!TIP]
> For Apple Silicon users, you may need to add `--platform linux/amd64` to the `docker run` command to ensure
> compatibility. For example: `docker build --platform=linux/arm64 --no-cache --tag livestock-data-catalogue-ui`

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

The production image needs the production variables in [Configuration](#configuration), or it will not start.

### Docker Compose

A local environment with:

- Floci (replacing Localstack) for AWS services (S3, SQS)
- Redis
- MongoDB
- This service
- A commented out backend example

```bash
docker compose up --build -d
```

See [With Docker Compose](#with-docker-compose) for the ports.

## Dependabot and SonarQube Cloud

### Dependabot

We have added an example dependabot configuration file to the repository. You can enable it by renaming
the [.github/example.dependabot.yml](.github/example.dependabot.yml) to `.github/dependabot.yml`

### SonarQube Cloud

SonarQube Cloud analyses pull requests from this repository and every push to
`main`. See the
[project dashboard](https://sonarcloud.io/summary/new_code?id=DEFRA_livestock-data-catalogue-ui).

## Branching and contributing

- Use GitHub flow. Never commit to `main`.
- Branch from `main` and keep each pull request small and focused on one change.
- The pre-commit hook must pass. Do not skip it.
- Update the README, the environment variable table, `.env.example` and the CDP config in the same pull request when you
  change them.
- A pull request needs at least one approving review and passing checks.
- Squash and merge. The squash message follows the commit rules: a subject of 50 characters or fewer, in the imperative,
  capitalised, with no full stop, then a body that says what changed and why.
- Set the SemVer version in `package.json` for a release.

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
