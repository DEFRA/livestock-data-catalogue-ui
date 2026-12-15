import { createDataAssetSearch, searchDataAssets } from './related-search.js'

const identifier = 'DA11111'
const lookedUpIdentifier = 'DA11112'

function dataAsset(id, state) {
  return {
    type: 'dataAssets',
    id,
    attributes: { titleName: `Example ${id}` },
    relationships: {
      publicationState: { data: { type: 'publicationStates', id: state } }
    }
  }
}

function clientThatFinds(found) {
  return {
    get: vi.fn((path) =>
      Promise.resolve(
        path === '/v1/data-assets'
          ? { body: { data: [], meta: { total: 0 } } }
          : { body: { data: found } }
      )
    )
  }
}

const search = (words) => ({ q: words })

describe('#createDataAssetSearch', () => {
  test('Should have the label it is given, and the same hint and button as every search', async () => {
    const run = createDataAssetSearch({ label: 'Search for the replacement' })

    const { view } = await run({
      client: clientThatFinds(null),
      query: {},
      identifier
    })

    expect(view).toMatchObject({
      label: 'Search for the replacement',
      hint: 'Enter words from its title or description, or its identifier',
      buttonText: 'Search',
      hidesForm: true
    })
  })

  test('Should have the label of the related resource search by default', async () => {
    const { view } = await searchDataAssets({
      client: clientThatFinds(null),
      query: {},
      identifier
    })

    expect(view.label).toBe('Search for a data asset')
  })

  test('Should offer a data asset found by its identifier when it may be chosen', async () => {
    const run = createDataAssetSearch({ canChoose: () => true })

    const { choices, view } = await run({
      client: clientThatFinds(dataAsset(lookedUpIdentifier, 'DRAFT')),
      query: search(lookedUpIdentifier),
      identifier
    })

    expect(choices).toEqual([
      {
        value: lookedUpIdentifier,
        text: `Example ${lookedUpIdentifier}`,
        hint: lookedUpIdentifier
      }
    ])
    expect(view.hidesForm).toBe(false)
  })

  test('Should leave out a data asset found by its identifier when it may not be chosen, so it is as if nothing matched', async () => {
    const run = createDataAssetSearch({
      canChoose: ({ relationships }) =>
        relationships.publicationState.data.id !== 'DRAFT'
    })

    const { choices, view } = await run({
      client: clientThatFinds(dataAsset(lookedUpIdentifier, 'DRAFT')),
      query: search(lookedUpIdentifier),
      identifier
    })

    expect(choices).toEqual([])
    expect(view.result.text).toContain('No data assets match')
  })
})
