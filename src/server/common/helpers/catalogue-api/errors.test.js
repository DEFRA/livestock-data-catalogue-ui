import { errorCodesInContract } from '#/test-helpers/openapi.js'
import {
  CatalogueApiError,
  classify,
  errorFromResponse,
  errorKinds,
  errorTable,
  invalidResponseError
} from './errors.js'

function errors(...codes) {
  return codes.map((code) => ({ code }))
}

describe('#errorTable', () => {
  test('Should have a meaning for every error code in the pinned backend contract, so a new code never reaches a user unplanned', () => {
    const unknownCodes = [...errorCodesInContract()].filter(
      (code) => !Object.hasOwn(errorTable, code)
    )

    expect(unknownCodes).toEqual([])
  })

  test('Should not have a meaning for a code the backend no longer sends, except the ones the UI plans for', () => {
    const planned = new Set([
      'DATA_CUSTODIAN_RECOMMENDED',
      'PERSON_NOT_REGISTERED'
    ])
    const contractCodes = errorCodesInContract()

    const extra = Object.keys(errorTable).filter(
      (code) => !contractCodes.has(code) && !planned.has(code)
    )

    expect(extra).toEqual([])
  })

  test.each([
    ['FORBIDDEN', errorKinds.notFound],
    ['NOT_FOUND', errorKinds.notFound],
    ['DATA_STEWARD_ONLY', errorKinds.notFound],
    ['ASK_CATALOGUE_ADMINISTRATOR', errorKinds.notFound],
    ['NO_CURRENT_DATA_OWNER', errorKinds.notFound],
    ['UNKNOWN_CODE', errorKinds.field],
    ['CHOOSE_REGISTERED_PERSON', errorKinds.field],
    ['TITLE_NAME_IN_USE', errorKinds.field],
    ['LIST_FULL', errorKinds.field],
    ['INVALID_STATE_CHANGE', errorKinds.refusal],
    ['PERSON_NOT_IN_DIRECTORY', errorKinds.refusal],
    ['PERSON_NOT_REGISTERED', errorKinds.refusal],
    ['DRAFT_IS_LINKED', errorKinds.refusal],
    ['REVISION_MISMATCH', errorKinds.revision],
    ['ATTRIBUTE_OUTSTANDING', errorKinds.check],
    ['INFORMATION_ASSET_REQUIRED', errorKinds.check],
    ['DATA_CUSTODIAN_RECOMMENDED', errorKinds.recommendation],
    ['UNKNOWN_MEMBER', errorKinds.problem],
    ['READ_ONLY', errorKinds.problem],
    ['REVISION_REQUIRED', errorKinds.problem],
    ['UNEXPECTED', errorKinds.unavailable],
    ['DIRECTORY_UNAVAILABLE', errorKinds.unavailable],
    ['TOO_MANY_REQUESTS', errorKinds.tooManyRequests]
  ])('Should say %s means %s', (code, kind) => {
    expect(errorTable[code].kind).toBe(kind)
  })

  test('Should give the words that do not depend on the page, and leave the rest to the page', () => {
    expect(errorTable.NEGATIVE_BYTE_SIZE.message).toBe(
      'Size cannot be negative'
    )
    expect(errorTable.CODE_IN_USE.message).toBe(
      'A value with this code already exists'
    )
    expect(errorTable.REQUIRED.message).toBeNull()
    expect(errorTable.NAME_IN_USE.message).toBeNull()
  })

  test('Should be read-only', () => {
    expect(Object.isFrozen(errorTable)).toBe(true)
  })
})

describe('#classify', () => {
  test('Should decide by the code, so a 404 with a field code is a field error, not Page not found (UD7)', () => {
    expect(classify(404, errors('UNKNOWN_CODE'))).toBe(errorKinds.field)
    expect(classify(404, errors('CHOOSE_REGISTERED_PERSON'))).toBe(
      errorKinds.field
    )
    expect(classify(404, errors('NOT_FOUND'))).toBe(errorKinds.notFound)
  })

  test('Should never make Page not found from a status alone', () => {
    expect(classify(404, [])).toBe(errorKinds.problem)
    expect(classify(403, [])).toBe(errorKinds.problem)
  })

  test('Should sign in again for a 401, whatever the body says', () => {
    expect(classify(401, [])).toBe(errorKinds.signIn)
    expect(classify(401, errors('FORBIDDEN'))).toBe(errorKinds.signIn)
  })

  test('Should sign in again for a 401 because of its status, as the API sends no code with it, and not know an invalid_token code', () => {
    expect(Object.hasOwn(errorTable, 'invalid_token')).toBe(false)
    expect(classify(401, [])).toBe(errorKinds.signIn)
    expect(classify(400, errors('invalid_token'))).toBe(errorKinds.problem)
  })

  test('Should treat a 429 and a failure with no code by what they are', () => {
    expect(classify(429, [])).toBe(errorKinds.tooManyRequests)
    expect(classify(500, [])).toBe(errorKinds.unavailable)
    expect(classify(502, [])).toBe(errorKinds.unavailable)
    expect(classify(503, [])).toBe(errorKinds.unavailable)
    expect(classify(418, [])).toBe(errorKinds.problem)
  })

  test('Should treat a code the UI does not know as a UI defect, never as a message', () => {
    expect(classify(400, errors('A_NEW_CODE'))).toBe(errorKinds.problem)
    expect(classify(400, errors('constructor'))).toBe(errorKinds.problem)
    expect(classify(400, errors('__proto__'))).toBe(errorKinds.problem)
  })

  test('Should give every code in the table the meaning the table says, when it is the only code', () => {
    for (const [code, { kind }] of Object.entries(errorTable)) {
      expect(classify(400, errors(code))).toBe(kind)
    }
  })

  test('Should let the most serious meaning decide when there are several errors', () => {
    expect(classify(400, errors('REQUIRED', 'REQUIRED'))).toBe(errorKinds.field)
    expect(classify(400, errors('REQUIRED', 'UNKNOWN_MEMBER'))).toBe(
      errorKinds.problem
    )
    expect(classify(400, errors('REQUIRED', 'NOT_FOUND'))).toBe(
      errorKinds.notFound
    )
    expect(classify(409, errors('REQUIRED', 'REVISION_MISMATCH'))).toBe(
      errorKinds.revision
    )
  })
})

describe('#CatalogueApiError', () => {
  test('Should have a fixed message with only its code, never what the API said', () => {
    const error = errorFromResponse(400, 'POST', [
      { code: 'REQUIRED', pointer: '/data/attributes/titleName' }
    ])

    expect(error).toBeInstanceOf(Error)
    expect(error.message).toBe('The catalogue API call failed (REQUIRED)')
    expect(error).toMatchObject({
      name: 'CatalogueApiError',
      kind: errorKinds.field,
      code: 'REQUIRED',
      status: 400,
      method: 'POST'
    })
  })

  test('Should make a code of its own when there are no API errors', () => {
    expect(errorFromResponse(502, 'GET', []).code).toBe(
      'CATALOGUE_API_STATUS_502'
    )
  })

  test('Should say whether the API reported a code', () => {
    const error = errorFromResponse(400, 'POST', errors('REQUIRED', 'TOO_LONG'))

    expect(error.hasCode('TOO_LONG')).toBe(true)
    expect(error.hasCode('NOT_FOUND')).toBe(false)
  })

  test('Should say a change may have been saved when the UI stopped waiting, but not a read', () => {
    const unavailable = (method) =>
      new CatalogueApiError({
        kind: errorKinds.unavailable,
        code: 'CATALOGUE_API_TIMEOUT',
        method
      })

    expect(unavailable('PATCH').mayHaveSaved).toBe(true)
    expect(unavailable('POST').mayHaveSaved).toBe(true)
    expect(unavailable('DELETE').mayHaveSaved).toBe(true)
    expect(unavailable('GET').mayHaveSaved).toBe(false)
    expect(
      errorFromResponse(409, 'PATCH', errors('NAME_IN_USE')).mayHaveSaved
    ).toBe(false)
  })

  test.each(['POST', 'PATCH', 'DELETE'])(
    'Should say a %s may have been saved when the answer was not one the UI could read',
    (method) => {
      expect(invalidResponseError(method).mayHaveSaved).toBe(true)
    }
  )

  test('Should not say a read may have been saved, whatever went wrong', () => {
    expect(invalidResponseError('GET').mayHaveSaved).toBe(false)
  })

  test.each([
    ['a field error', errorFromResponse(400, 'POST', errors('REQUIRED'))],
    [
      'a refusal',
      errorFromResponse(409, 'POST', errors('INVALID_STATE_CHANGE'))
    ],
    ['a missing page', errorFromResponse(404, 'PATCH', errors('NOT_FOUND'))],
    [
      'a changed revision',
      errorFromResponse(412, 'PATCH', errors('REVISION_MISMATCH'))
    ],
    [
      'a rate limit',
      errorFromResponse(429, 'POST', errors('TOO_MANY_REQUESTS'))
    ],
    ['a UI defect', errorFromResponse(400, 'POST', errors('UNKNOWN_MEMBER'))]
  ])(
    'Should not say a change may have been saved after %s, because the API answered and said no',
    (_scenario, error) => {
      expect(error.mayHaveSaved).toBe(false)
    }
  )

  test('Should name where a response failed its checks, without its values', () => {
    const error = invalidResponseError('GET', ['data.0.id: string.base'])

    expect(error).toMatchObject({
      kind: errorKinds.invalidResponse,
      code: 'CATALOGUE_API_INVALID_RESPONSE',
      problems: ['data.0.id: string.base']
    })
    expect(invalidResponseError('GET').problems).toEqual([])
  })
})
