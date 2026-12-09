import { exampleResponse } from '#/test-helpers/openapi.js'
import { dataAssetActionDocument } from './change-schemas.js'
import { checkAgainst } from './response-schemas.js'

const path = '/v1/data-assets/{dataAssetIdentifier}/publications'

describe('#dataAssetActionDocument, for publishing', () => {
  test("Should accept the contract's example of publishing", () => {
    const { body } = exampleResponse(path, 'post', 201, 'published')

    expect(checkAgainst(dataAssetActionDocument, body).isValid).toBe(true)
  })

  test.each([
    ['no meta', (body) => delete body.meta],
    ['no returnedToDraft', (body) => (body.meta = {})],
    ['another type', (body) => (body.data.type = 'dataAssets')],
    ['an ID that is not a GUID', (body) => (body.data.id = 'c1')],
    ['no data', (body) => delete body.data]
  ])('Should refuse an answer with %s', (_name, change) => {
    const { body } = exampleResponse(path, 'post', 201, 'published')
    change(body)

    expect(checkAgainst(dataAssetActionDocument, body).isValid).toBe(false)
  })

  test('Should accept members it does not read, such as the recommendations', () => {
    const { body } = exampleResponse(path, 'post', 201, 'published')
    body.meta.somethingNew = true

    expect(checkAgainst(dataAssetActionDocument, body).isValid).toBe(true)
  })
})

describe('#dataAssetActionDocument', () => {
  test.each([
    ['deprecating', '/v1/data-assets/{dataAssetIdentifier}/deprecations'],
    ['retiring', '/v1/data-assets/{dataAssetIdentifier}/retirements']
  ])("Should accept the contract's example of %s", (_name, actionPath) => {
    const { body } = exampleResponse(actionPath, 'post', 201)

    expect(checkAgainst(dataAssetActionDocument, body).isValid).toBe(true)
  })

  test('Should refuse an answer that is not a change history entry', () => {
    const { body } = exampleResponse(
      '/v1/data-assets/{dataAssetIdentifier}/deprecations',
      'post',
      201
    )
    body.data.type = 'dataAssets'

    expect(checkAgainst(dataAssetActionDocument, body).isValid).toBe(false)
  })
})
