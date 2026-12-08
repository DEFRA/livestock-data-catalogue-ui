import { referenceLists } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { hasOperation, openApi } from '#/test-helpers/openapi.js'
import {
  addableSlugs,
  listAddress,
  listSlugs,
  pageForSlug,
  referenceListPages,
  referenceListsAddress
} from './reference-list-catalogue.js'
import { fieldsFor } from './reference-value-fields.js'

const listCount = 16
const addableCount = 13
const mediaType = 'application/vnd.api+json'

function resolve(node) {
  if (!node?.$ref) {
    return node
  }
  return resolve(
    node.$ref
      .slice('#/'.length)
      .split('/')
      .reduce((parent, key) => parent[key], openApi)
  )
}

/** The type and the attributes a list's create request has, from the contract */
function createRequestOf(path) {
  const schema = resolve(
    openApi.paths[path].post.requestBody.content[mediaType].schema
  )
  const { type, attributes } = schema.properties.data.properties
  return {
    type: type.const,
    members: Object.keys(resolve(attributes).properties).sort()
  }
}

describe('The reference list pages', () => {
  test('Should have a page for each of the 16 lists, 13 that take new values and 3 code lists', () => {
    expect(referenceListPages).toHaveLength(listCount)
    expect(referenceListPages.filter(({ canAdd }) => canAdd)).toHaveLength(
      addableCount
    )
    expect(
      referenceListPages.filter(({ canAdd }) => !canAdd).map(({ key }) => key)
    ).toEqual([
      'updateFrequencies',
      'relationshipTypes',
      'securityClassifications'
    ])
  })

  test('Should find each list by the end of its API address, with a name of its own', () => {
    expect(listSlugs).toEqual(
      Object.values(referenceLists).map((path) => path.replace('/v1/', ''))
    )
    expect(new Set(referenceListPages.map(({ name }) => name)).size).toBe(
      listCount
    )
    expect(pageForSlug('licences').key).toBe('licences')
    expect(pageForSlug('colours')).toBeUndefined()
    expect(addableSlugs).not.toContain('update-frequencies')
    expect(listAddress(pageForSlug('domains'))).toBe(
      `${referenceListsAddress}/domains`
    )
  })

  test.each(referenceListPages.map((page) => [page.key, page]))(
    'Should agree with the pinned contract about %s: whether it takes new values, its type and its members',
    (_key, page) => {
      expect(hasOperation(page.path, 'get')).toBe(true)
      expect(hasOperation(page.path, 'post')).toBe(page.canAdd)
      if (page.canAdd) {
        const { type, members } = createRequestOf(page.path)

        expect(type).toBe(page.key)
        expect(
          fieldsFor(page)
            .map(({ id }) => id)
            .sort()
        ).toEqual(members)
      }
    }
  )

  test('Should give a licence no description, and 4 lists their extra members', () => {
    expect(pageForSlug('licences').hasDescription).toBe(false)
    expect(
      referenceListPages
        .filter(({ extras }) => extras.length > 0)
        .map(({ key, extras }) => [key, extras.map(({ id }) => id)])
    ).toEqual([
      ['categories', ['vocabularyReference']],
      ['jurisdictions', ['reference']],
      ['distributionFormats', ['mediaType']],
      ['licences', ['versionNumber', 'reference']]
    ])
  })
})
