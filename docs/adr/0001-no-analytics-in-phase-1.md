# 1. No analytics and no non-essential cookies in Phase 1

- Status: accepted as an interim team decision on 7 December 2026 (UQ3 and UD9 in the UI plan), because the team has no product owner yet. To confirm when one is appointed
- Date: 8 December 2026
- Jira: [LDATSPR-31](https://eaflood.atlassian.net/browse/LDATSPR-31)

## Context

The service came from the Core Delivery Platform (CDP) frontend template, which includes Google Tag Manager, an analytics cookie, a cookie banner and a consent cookie. Google Tag Manager loaded only after a user accepted analytics, and only if `GOOGLE_TAG_MANAGER_KEY` was set.

The catalogue is a staff service. It has no agreed need for analytics. Google would be a new third party that receives page addresses, titles and IP addresses, so using it would need an update to the privacy notice and a data protection impact assessment (DPIA) first. The template also allowed Google's hosts in the content security policy (CSP), which let scripts, frames and connections reach them even while analytics was off.

CDP's `@defra/cdp-metrics` package is already installed and counts what the service does, with no personal data.

## Decision

In Phase 1 the service has no analytics and no non-essential cookies:

- Google Tag Manager, its partials, the analytics cookie, the cookie banner and its script, the consent cookie, the `POST /cookies` route and the `GOOGLE_TAG_MANAGER_KEY` setting are removed.
- The CSP names no Google Tag Manager or Google Analytics host, whatever is decided about analytics later.
- With essential cookies only, no permission is needed, so there is no banner. The cookies page lists the essential cookies.
- The old consent cookie (named after the service, ending `_policy`) is no longer set, and nothing reads it. It is left to expire in browsers that still hold it (it lasted 1 year), rather than being cleared by the server.
- Every page, including error pages, and every redirect keeps `Cache-Control: no-store`, so browsers don't keep pages in their cache or for the Back button. Files (assets and the favicon) and the JSON health check don't send it.
- The service is measured with counts from `@defra/cdp-metrics`, with no personal data.

If analytics is ever agreed, the change that adds it must first update the privacy notice and DPIA, and puts back only the hosts it needs in the CSP, a cookie banner and a consent choice that works without JavaScript.

## Consequences

Good:

- No new third party for the privacy notice and DPIA, and no data about staff goes to Google.
- A tighter CSP: scripts, frames and connections can no longer reach Google's hosts.
- Less code and fewer settings to maintain, and no cookie banner for users to deal with.

Bad:

- No page-level usage figures. Counts from `@defra/cdp-metrics` and the platform's logs are the only measures.
- Adding analytics later is a deliberate change with its own review, rather than a setting.

## Alternatives considered

- **Keep the template's analytics, off until `GOOGLE_TAG_MANAGER_KEY` is set.** The code and the Google hosts in the CSP would stay, so a later setting could turn on tracking without a review of the privacy notice and DPIA.
- **Remove only the Google hosts from the CSP.** The hosts go whatever is decided. The rest of the analytics code would then be dead code, which is untested and easy to turn on by mistake.

## Sources

- GOV.UK Service Manual, [Working with cookies and similar technologies](https://www.gov.uk/service-manual/technology/working-with-cookies-and-similar-technologies) and [Measuring success](https://www.gov.uk/service-manual/measuring-success)
- UI plan: decision UD9, question UQ3 and the threat model's SQ9
