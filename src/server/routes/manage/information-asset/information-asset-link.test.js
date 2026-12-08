import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { informationAssetResource } from '#/test-helpers/information-assets.js'
import { loadChoices } from '../questions/fields/choice-field.js'
import {
  addInformationAssetAndLink,
  informationAssetAddedPage,
  InformationAssetNotLinkedError,
  informationAssetNotLinked
} from './information-asset-link.js'

/**
 * Linking a data asset to the information asset that has just been added, the
 * page that says so when someone else changed the data asset first, and what
 * the choice of information assets says about each (UI-PAGES.md section 5.8).
 */

const identifier = 'DA11111'
const addedId = '00000000-0000-4000-8000-000000000499'
const saved = {
  body: {
    data: { id: addedId, attributes: { name: 'Example New Information Asset' } }
  }
}
const linkedAnswer = {
  status: 200,
  revision: 4,
  body: { meta: { returnedToDraft: false } }
}

describe('#addInformationAssetAndLink', () => {
  test('Should link the data asset to the information asset that was added, with the revision the page was opened at, sending only the link', async () => {
    const client = { patch: vi.fn(async () => linkedAnswer) }

    const result = await addInformationAssetAndLink({
      client,
      identifier,
      revision: 3,
      saved
    })

    const [path, options] = client.patch.mock.calls[0]
    expect(path).toBe('/v1/data-assets/DA11111')
    expect(options.revision).toBe(3)
    expect(options.body).toEqual({
      data: {
        type: 'dataAssets',
        id: identifier,
        relationships: {
          informationAsset: {
            data: { type: 'informationAssets', id: addedId }
          }
        }
      }
    })
    expect(result.body).toBe(linkedAnswer.body)
    expect(result.savedRecord).toEqual({
      type: 'informationAssets',
      id: addedId
    })
  })

  test('Should say it was added and not linked when someone else changed the data asset first (412)', async () => {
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

    const failure = await addInformationAssetAndLink({
      client,
      identifier,
      revision: 3,
      saved
    }).catch((error) => error)

    expect(failure).toBeInstanceOf(InformationAssetNotLinkedError)
    expect(failure.hasCode(informationAssetNotLinked)).toBe(true)
    expect(failure.title).toBe('Example New Information Asset')
    expect(failure.savedRecord).toEqual({
      type: 'informationAssets',
      id: addedId
    })
  })

  test('Should refuse an identifier that is not one, so nothing else becomes part of the path', async () => {
    const client = { patch: vi.fn() }

    await expect(
      addInformationAssetAndLink({
        client,
        identifier: '../x',
        revision: 3,
        saved
      })
    ).rejects.toMatchObject({ code: 'CATALOGUE_API_INVALID_PATH' })
    expect(client.patch).not.toHaveBeenCalled()
  })
})

describe('#informationAssetAddedPage', () => {
  const error = new InformationAssetNotLinkedError({
    title: 'Example New Information Asset',
    id: addedId
  })

  test('Should say the information asset was added and was not linked, and link to the question that chooses it', () => {
    expect(
      informationAssetAddedPage(
        { identifier },
        { error, flow: { isAdding: false, returnTo: undefined } }
      )
    ).toEqual({
      heading: 'Example New Information Asset was added',
      paragraphs: [
        'Someone else changed this data asset after you opened the page, so Example New Information Asset was not linked to it.',
        'Choose it from the list of information assets.'
      ],
      links: [
        {
          text: 'Choose the information asset',
          href: '/manage/data-assets/DA11111/information-asset/choose'
        }
      ]
    })
  })

  test('Should keep where the user came from', () => {
    const [link] = informationAssetAddedPage(
      { identifier },
      { error, flow: { isAdding: false, returnTo: 'publish' } }
    ).links

    expect(link.href).toBe(
      '/manage/data-assets/DA11111/information-asset/choose?return=publish'
    )
  })
})

describe('The choice of information assets', () => {
  const field = { list: 'informationAssets' }

  const classification = (code, name) => ({
    type: 'securityClassifications',
    id: code,
    attributes: { code, name }
  })

  async function choicesFrom(records) {
    clearReferenceDataCache()
    const client = {
      get: vi.fn(async (path) =>
        path === '/v1/security-classifications'
          ? {
              body: {
                data: [
                  classification('OFFICIAL', 'OFFICIAL'),
                  classification('OFFICIAL_SENSITIVE', 'OFFICIAL-SENSITIVE')
                ]
              },
              cacheControl: 'public, max-age=300'
            }
          : { body: { data: records, links: { next: null } } }
      )
    }

    return loadChoices(client, field)
  }

  test('Should say the classification and the retention period of each, and sort them by name', async () => {
    const choices = await choicesFrom([
      informationAssetResource({
        id: '00000000-0000-4000-8000-000000000402',
        name: 'Zebra Records',
        retention: '1 year'
      }),
      informationAssetResource({
        id: '00000000-0000-4000-8000-000000000401',
        name: 'Alpha Records',
        retention: '2 years',
        classification: 'OFFICIAL_SENSITIVE'
      })
    ])

    expect(choices).toEqual([
      {
        value: '00000000-0000-4000-8000-000000000401',
        text: 'Alpha Records',
        hint: 'OFFICIAL-SENSITIVE, kept for 2 years'
      },
      {
        value: '00000000-0000-4000-8000-000000000402',
        text: 'Zebra Records',
        hint: 'OFFICIAL, kept for 1 year'
      }
    ])
  })

  test('Should leave out what is missing, never write a code, and leave out a record with no name', async () => {
    const noClassification = informationAssetResource({ name: 'No Class' })
    noClassification.relationships.securityClassification = { data: null }
    const noRetention = informationAssetResource({
      id: '00000000-0000-4000-8000-000000000402',
      name: 'No Retention',
      classification: 'TOP_SECRET'
    })
    delete noRetention.attributes.retentionPeriodDescription
    const noHint = informationAssetResource({
      id: '00000000-0000-4000-8000-000000000403',
      name: 'No Hint'
    })
    noHint.attributes.retentionPeriodDescription = ''
    noHint.relationships.securityClassification = { data: null }
    const noName = informationAssetResource({
      id: '00000000-0000-4000-8000-000000000404'
    })
    delete noName.attributes.name

    const choices = await choicesFrom([
      noClassification,
      noRetention,
      noHint,
      noName
    ])

    expect(choices.map(({ text, hint }) => [text, hint])).toEqual([
      ['No Class', 'kept for 7 years after the last change'],
      ['No Hint', undefined],
      ['No Retention', 'Name not available']
    ])
  })
})
