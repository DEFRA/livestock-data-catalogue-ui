import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

import {
  asFetchResponse,
  exampleResponse,
  hasOperation,
  openApi
} from './openapi.js'

const contractFolder = new URL('../contracts/backend/', import.meta.url)

describe('#pinned backend contract', () => {
  test('Should say which backend release and checksum it is, so it is only updated on purpose', () => {
    const readme = readFileSync(new URL('README.md', contractFolder), 'utf8')
    const checksum = createHash('sha256')
      .update(readFileSync(new URL('openapi.yaml', contractFolder)))
      .digest('hex')

    expect(readme).toContain(checksum)
    expect(readme).toContain('- Backend release: 0.19.0')
    expect(readme).toContain(
      `- Document version (\`info.version\`): ${openApi.info.version}`
    )
  })

  test('Should describe the endpoints the client calls', () => {
    expect(hasOperation('/v1/me', 'get')).toBe(true)
    expect(hasOperation('/v1/organisations', 'get')).toBe(true)
    expect(hasOperation('/v1/not-an-endpoint', 'get')).toBe(false)
  })

  test('Should read an example with the headers its response documents', () => {
    const { body, init } = exampleResponse('/v1/domains', 'get', 200)

    expect(body.data[0].type).toBe('domains')
    expect(init).toMatchObject({
      status: 200,
      headers: {
        'content-type': 'application/vnd.api+json',
        'cache-control': 'public, max-age=300'
      }
    })
  })

  test('Should read an example from a shared response', () => {
    const { body, init } = exampleResponse('/v1/me', 'get', 403)

    expect(init.status).toBe(403)
    expect(body.errors[0].code).toBe('FORBIDDEN')
  })

  test("Should read a named example that is a reference to one of the document's shared examples", () => {
    const { body } = exampleResponse(
      '/v1/data-assets/{dataAssetIdentifier}',
      'get',
      200,
      'publishedForCatalogueUser'
    )

    expect(body.data.id).toBe('DA11111')
    expect(body.data.meta.permissions.canManage).toBe(false)
  })

  test('Should turn an example into the arguments fetch mock takes', () => {
    const [text, init] = asFetchResponse(
      exampleResponse('/v1/me', 'get', 200),
      { etag: '"1"' }
    )

    expect(JSON.parse(text).data.type).toBe('signedInUsers')
    expect(init.headers.etag).toBe('"1"')
    expect(init.headers['content-type']).toBe('application/vnd.api+json')
  })

  test('Should name an example that is missing', () => {
    expect(() => exampleResponse('/v1/me', 'get', 200, 'nobody')).toThrow(
      'no example nobody'
    )
    expect(() => exampleResponse('/v1/me', 'get', 418)).toThrow(
      'no example for get /v1/me 418'
    )
    expect(() => exampleResponse('/v1/not-an-endpoint', 'get', 200)).toThrow(
      'no get /v1/not-an-endpoint'
    )
  })
})
