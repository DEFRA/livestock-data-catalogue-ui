import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import {
  addDataServiceAndLink,
  dataServiceAddedPage,
  DataServiceNotLinkedError,
  dataServiceNotLinked
} from './data-service-link.js'

/**
 * Linking a distribution to the data service that has just been added, and what
 * the user is told when someone else changed the data asset meanwhile
 * (UI-PAGES.md section 5.7).
 */

const identifier = 'DA11111'
const distributionId = '00000000-0000-4000-8000-000000000601'
const serviceId = '00000000-0000-4000-8000-000000000599'
const saved = {
  body: {
    data: { id: serviceId, attributes: { titleName: 'Example New Service' } }
  }
}
const linkedAnswer = {
  status: 200,
  revision: 4,
  body: {
    data: { type: 'distributions', id: distributionId },
    meta: { returnedToDraft: false }
  }
}

function details(client) {
  return { client, identifier, distributionId, revision: 3, saved }
}

describe('#addDataServiceAndLink', () => {
  test('Should link the distribution to the data service with the revision the page was opened at, sending only the link', async () => {
    const client = { patch: vi.fn(async () => linkedAnswer) }

    await addDataServiceAndLink(details(client))

    expect(client.patch).toHaveBeenCalledOnce()
    const [path, options] = client.patch.mock.calls[0]
    expect(path).toBe(`/v1/data-assets/DA11111/distributions/${distributionId}`)
    expect(options.revision).toBe(3)
    expect(options.body).toEqual({
      data: {
        type: 'distributions',
        id: distributionId,
        relationships: {
          dataService: { data: { type: 'dataServices', id: serviceId } }
        }
      }
    })
    expect(options.schema).toBeDefined()
  })

  test("Should answer with the API's answer to linking, and the data service that was added as what to log", async () => {
    const client = { patch: vi.fn(async () => linkedAnswer) }

    const result = await addDataServiceAndLink(details(client))

    expect(result.body).toBe(linkedAnswer.body)
    expect(result.revision).toBe(4)
    expect(result.savedRecord).toEqual({ type: 'dataServices', id: serviceId })
  })

  test('Should say the data service was added and not linked when someone else changed the data asset first (412), with its title and ID', async () => {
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

    const failure = await addDataServiceAndLink(details(client)).catch(
      (error) => error
    )

    expect(failure).toBeInstanceOf(DataServiceNotLinkedError)
    expect(failure).toBeInstanceOf(CatalogueApiError)
    expect(failure.hasCode(dataServiceNotLinked)).toBe(true)
    expect(failure.kind).toBe(errorKinds.refusal)
    expect(failure.title).toBe('Example New Service')
    expect(failure.savedRecord).toEqual({ type: 'dataServices', id: serviceId })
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
    async (_name, error) => {
      const client = {
        patch: vi.fn(async () => {
          throw error
        })
      }

      await expect(addDataServiceAndLink(details(client))).rejects.toBe(error)
    }
  )

  test('Should refuse an ID that is not a UUID, so nothing else becomes part of the path', async () => {
    const client = { patch: vi.fn() }

    await expect(
      addDataServiceAndLink({ ...details(client), distributionId: '../x' })
    ).rejects.toMatchObject({ code: 'CATALOGUE_API_INVALID_PATH' })
    expect(client.patch).not.toHaveBeenCalled()
  })
})

describe('#dataServiceAddedPage', () => {
  const page = dataServiceAddedPage('Example Movements API', distributionId)
  const error = new DataServiceNotLinkedError({
    title: 'Example New Service',
    id: serviceId
  })

  test('Should say the data service was added and was not linked, and link to the question that chooses it', () => {
    expect(
      page(
        { identifier },
        { error, flow: { isAdding: false, returnTo: undefined } }
      )
    ).toEqual({
      heading: 'Example New Service was added',
      paragraphs: [
        'Someone else changed this data asset after you opened the page, so Example New Service was not linked to Example Movements API.',
        'Choose it from the list of data services.'
      ],
      links: [
        {
          text: 'Choose the data service for Example Movements API',
          href: `/manage/data-assets/DA11111/distributions/${distributionId}/data-service`
        }
      ]
    })
  })

  test('Should keep the user in the steps of adding, and where they came from', () => {
    const [link] = page(
      { identifier },
      { error, flow: { isAdding: true, returnTo: 'publish' } }
    ).links

    expect(link.href).toBe(
      `/manage/data-assets/DA11111/distributions/${distributionId}/data-service?adding=yes&return=publish`
    )
  })
})
