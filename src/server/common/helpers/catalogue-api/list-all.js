import { invalidResponseError } from './errors.js'
import { listDocument } from './response-schemas.js'

const pageSize = 100
const maxPages = 50
const linkOrigin = 'https://backend.invalid'

function queryOfNextLink(next, path) {
  const link = URL.parse(next, linkOrigin)
  const isSameList = link?.origin === linkOrigin && link.pathname === path
  return isSameList ? link.searchParams : null
}

export async function listAll(client, path, { query = {} } = {}) {
  const data = []
  const included = []
  let pageQuery = { ...query, 'page[size]': pageSize }

  for (let page = 1; page <= maxPages; page++) {
    const { body } = await client.get(path, {
      query: pageQuery,
      schema: listDocument
    })
    data.push(...body.data)
    included.push(...(body.included ?? []))

    const next = body.links?.next
    if (!next) {
      return { data, included }
    }

    pageQuery = queryOfNextLink(next, path)
    if (pageQuery === null) {
      throw invalidResponseError('GET', ['links.next: not-this-list'])
    }
  }

  throw invalidResponseError('GET', ['links.next: too-many-pages'])
}
