import { shownForMilliseconds } from '../publish/publish-state.js'
import { outcomeKinds, rememberOutcome, takeOutcome } from './outcome-state.js'

/**
 * What an action keeps for its outcome page (UI-PAGES.md section 5.19, interim
 * decision 11): one outcome, in the server-side session, shown once and
 * forgotten after 2 minutes. How the pages use it is tested through them
 * (outcome-pages.test.js).
 */

function requestWithSession() {
  const store = new Map()
  return {
    yar: {
      get: (key) => store.get(key),
      set: (key, value) => store.set(key, value),
      clear: (key) => store.delete(key)
    }
  }
}

const identifier = 'DA11111'
const start = 1_000_000

describe('#takeOutcome', () => {
  test('Should give what the user did once, and then forget it', () => {
    const request = requestWithSession()
    rememberOutcome(
      request,
      { kind: outcomeKinds.deprecated, identifier, replacement: 'Example' },
      start
    )

    expect(
      takeOutcome(request, { kind: outcomeKinds.deprecated, identifier }, start)
    ).toEqual({
      kind: outcomeKinds.deprecated,
      identifier,
      replacement: 'Example',
      at: start
    })
    expect(
      takeOutcome(request, { kind: outcomeKinds.deprecated, identifier }, start)
    ).toBeNull()
  })

  test('Should give an outcome that has no data asset in its address, such as a deletion, whatever the identifier', () => {
    const request = requestWithSession()
    rememberOutcome(request, { kind: outcomeKinds.deleted, identifier }, start)

    expect(
      takeOutcome(request, { kind: outcomeKinds.deleted }, start)?.identifier
    ).toBe(identifier)
  })

  test('Should give nothing, and keep it, for another kind of action or another data asset', () => {
    const request = requestWithSession()
    rememberOutcome(request, { kind: outcomeKinds.retired, identifier }, start)

    expect(
      takeOutcome(request, { kind: outcomeKinds.deprecated, identifier }, start)
    ).toBeNull()
    expect(
      takeOutcome(
        request,
        { kind: outcomeKinds.retired, identifier: 'DA22222' },
        start
      )
    ).toBeNull()
    expect(
      takeOutcome(request, { kind: outcomeKinds.retired, identifier }, start)
    ).not.toBeNull()
  })

  test('Should give nothing when nothing was done', () => {
    expect(
      takeOutcome(
        requestWithSession(),
        { kind: outcomeKinds.retired, identifier },
        start
      )
    ).toBeNull()
  })

  test('Should give nothing after 2 minutes, and forget it', () => {
    const request = requestWithSession()
    rememberOutcome(request, { kind: outcomeKinds.retired, identifier }, start)

    expect(
      takeOutcome(
        request,
        { kind: outcomeKinds.retired, identifier },
        start + shownForMilliseconds + 1
      )
    ).toBeNull()
    expect(
      takeOutcome(request, { kind: outcomeKinds.retired, identifier }, start)
    ).toBeNull()
  })

  test('Should give it at exactly 2 minutes', () => {
    const request = requestWithSession()
    rememberOutcome(request, { kind: outcomeKinds.retired, identifier }, start)

    expect(
      takeOutcome(
        request,
        { kind: outcomeKinds.retired, identifier },
        start + shownForMilliseconds
      )
    ).not.toBeNull()
  })

  test('Should give nothing for an outcome with no time, which is not one the UI made', () => {
    const request = requestWithSession()
    request.yar.set('dataAssetOutcome', {
      kind: outcomeKinds.retired,
      identifier
    })

    expect(
      takeOutcome(request, { kind: outcomeKinds.retired, identifier }, start)
    ).toBeNull()
  })

  test('Should keep only the last action', () => {
    const request = requestWithSession()
    rememberOutcome(request, { kind: outcomeKinds.retired, identifier }, start)
    rememberOutcome(
      request,
      { kind: outcomeKinds.deleted, identifier: 'DA22222' },
      start
    )

    expect(
      takeOutcome(request, { kind: outcomeKinds.retired, identifier }, start)
    ).toBeNull()
    expect(
      takeOutcome(request, { kind: outcomeKinds.deleted }, start)?.identifier
    ).toBe('DA22222')
  })
})
