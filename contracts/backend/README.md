# The backend's API contract, pinned

`openapi.yaml` is a copy of the backend's OpenAPI document, kept here on purpose (UD17 in the UI plan). The UI's tests stub the backend at the `fetch` boundary with the examples in this copy, so a test never calls a real backend and the stubbed answers are the ones the backend's own tests keep in step with its routes.

- Source: `openapi/openapi.yaml` in [livestock-data-catalogue-backend](https://github.com/DEFRA/livestock-data-catalogue-backend)
- Backend release: 0.19.0
- Source commit: `a22fa6e`, "Address review findings: API test, examples, docs", on the backend's `seed-starting-records` branch (pull request #20, not yet merged to `main` when this was pinned). It adds an optional data service `endpointReference`, the change history role `SYSTEM` and the `MadeByDirectoryStatus` value `notApplicable`, with examples of a data service with no endpoint and of a change the service made itself, and makes small example and wording changes to the relationship types and the keyword example
- Document version (`info.version`): 0.1.0
- SHA-256 of `openapi.yaml`: `d8633d881e62d94932872ce519dd880f02ce89ec7940cda96d9b098e7b57dd6b`
- Pinned in: UI 0.7.0 (U7, [LDATSPR-36](https://eaflood.atlassian.net/browse/LDATSPR-36)); updated in UI 0.19.0 ([LDATSPR-68](https://eaflood.atlassian.net/browse/LDATSPR-68))

## Updating it

Update the copy in the pull request that needs a newer contract, and nowhere else:

1. Copy the backend's `openapi/openapi.yaml` over `openapi.yaml`, without editing it.
2. Update the list above: the backend release, the source commit, `info.version` and the checksum (`shasum -a 256 contracts/backend/openapi.yaml`).
3. Run `npm test`. A test fails when the checksum above doesn't match the copy, and others fail when an endpoint, header or example the UI uses has changed.

Never edit the copy by hand to make a test pass: the backend owns the contract.
