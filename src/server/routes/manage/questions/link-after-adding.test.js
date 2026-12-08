import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import { AddedNotLinkedError, linkAfterAdding } from './link-after-adding.js'

/**
 * Linking to a record that has just been added in a list of its own, and what
 * the user is told when someone else changed the data asset meanwhile (ADR 11).
 */

const code = 'EXAMPLE_NOT_LINKED'
const type = 'exampleRecords'
const id = '00000000-0000-4000-8000-000000000499'
const saved = { body: { data: { id, attributes: { name: 'Example Record' } } } }
const linkedAnswer = {
  status: 200,
  revision: 4,
  body: { meta: { returnedToDraft: false } }
}
const schema = { isSchema: true }

class ExampleNotLinkedError extends AddedNotLinkedError {
  constructor({ title, id: addedId }) {
    super({ code, type, id: addedId, title })
  }
}

function details(client) {
  return {
    client,
    saved,
    type,
    titleMember: 'name',
    revision: 3,
    path: '/v1/data-assets/DA11111',
    documentFor: (addedId) => ({ data: { link: addedId } }),
    schema,
    NotLinkedError: ExampleNotLinkedError
  }
}

describe('#linkAfterAdding', () => {
  test('Should send the link to the record that was added, with the revision the page was opened at', async () => {
    const client = { patch: vi.fn(async () => linkedAnswer) }

    await linkAfterAdding(details(client))

    expect(client.patch).toHaveBeenCalledExactlyOnceWith(
      '/v1/data-assets/DA11111',
      { body: { data: { link: id } }, revision: 3, schema }
    )
  })

  test("Should answer with the API's answer to linking, and the record that was added as what to log", async () => {
    const client = { patch: vi.fn(async () => linkedAnswer) }

    const result = await linkAfterAdding(details(client))

    expect(result.body).toBe(linkedAnswer.body)
    expect(result.revision).toBe(4)
    expect(result.savedRecord).toEqual({ type, id })
  })

  test('Should say the record was added and not linked when someone else changed the data asset first (412)', async () => {
    const client = {
      patch: vi.fn(async () => {
        throw new CatalogueApiError({
          kind: errorKinds.revision,
          code: 'REVISION_MISMATCH',
          status: 412,
          method: 'PATCH'
        })
      })
    }

    const failure = await linkAfterAdding(details(client)).catch(
      (error) => error
    )

    expect(failure).toBeInstanceOf(ExampleNotLinkedError)
    expect(failure).toBeInstanceOf(AddedNotLinkedError)
    expect(failure).toBeInstanceOf(CatalogueApiError)
    expect(failure.hasCode(code)).toBe(true)
    expect(failure.kind).toBe(errorKinds.refusal)
    expect(failure.title).toBe('Example Record')
    expect(failure.savedRecord).toEqual({ type, id })
    expect(failure.mayHaveSaved).toBe(false)
  })

  test.each([
    [
      'another refusal',
      new CatalogueApiError({
        kind: errorKinds.refusal,
        code: 'ID_MISMATCH',
        status: 409,
        errors: [{ code: 'ID_MISMATCH', status: '409' }]
      })
    ],
    ['something that is not an API error', new TypeError('broken')]
  ])(
    'Should let %s through, to be shown as it usually is',
    async (_n, error) => {
      const client = {
        patch: vi.fn(async () => {
          throw error
        })
      }

      await expect(linkAfterAdding(details(client))).rejects.toBe(error)
    }
  )
})
