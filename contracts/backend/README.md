# The backend's API contract, pinned

`openapi.yaml` is a copy of the backend's OpenAPI document, kept here on purpose (UD17 in the UI plan). The UI's tests stub the backend at the `fetch` boundary with the examples in this copy, so a test never calls a real backend and the stubbed answers are the ones the backend's own tests keep in step with its routes.

- Source: `openapi/openapi.yaml` in [livestock-data-catalogue-backend](https://github.com/DEFRA/livestock-data-catalogue-backend)
- Backend release: 0.20.1
- Source commit: `04de754`, "Remove code comments and design records (#22)", on the backend's `main` branch. It removes the design record references and shortens comments in the document, with no change to the contract
- Document version (`info.version`): 0.1.0
- SHA-256 of `openapi.yaml`: `29bbae50838d241e7ef5c7cfad1dd9f2427552d8709d90a253729f784fac9705`
- Pinned in: UI 0.7.0 (U7, [LDATSPR-36](https://eaflood.atlassian.net/browse/LDATSPR-36)); updated in UI 0.20.0

## Updating it

Update the copy in the pull request that needs a newer contract, and nowhere else:

1. Copy the backend's `openapi/openapi.yaml` over `openapi.yaml`, without editing it.
2. Update the list above: the backend release, the source commit, `info.version` and the checksum (`shasum -a 256 contracts/backend/openapi.yaml`).
3. Run `npm test`. A test fails when the checksum above doesn't match the copy, and others fail when an endpoint, header or example the UI uses has changed.

Never edit the copy by hand to make a test pass: the backend owns the contract.
