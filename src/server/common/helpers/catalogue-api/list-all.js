import { invalidResponseError } from './errors.js'
import { listDocument } from './response-schemas.js'

/**
 * Reads a whole list that the API pages (UD24): choice and name lists ask for
 * 100 items a page and follow `links.next` to the end, because the API pages
 * every list at 10 by default.
 */

const pageSize = 100
// 50 pages of 100 is 5,000 items: more than any choice list should ever hold,
// and a stop for a `next` link that never ends
const maxPages = 50
// A stand-in origin to read the relative `next` link with
const linkOrigin = 'https://backend.invalid'

/**
 * The query of a `next` link, which must be the same list. A link to anywhere
 * else is refused, so a response can't send the user's token to another path.
 * @param {string} next - the link, such as /v1/organisations?page%5Bnumber%5D=2
 * @param {string} path - the list's path
 * @returns {URLSearchParams|null} null when the link isn't for this list
 */
function queryOfNextLink(next, path) {
  const link = URL.parse(next, linkOrigin)
  const isSameList = link?.origin === linkOrigin && link.pathname === path
  return isSameList ? link.searchParams : null
}

/**
 * @param {ReturnType<import('./client.js').createCatalogueApiClient>} client
 * @param {string} path - the list's path, such as /v1/organisations
 * @param {object} [options]
 * @param {object} [options.query] - other query parameters, such as include
 * @returns {Promise<{ data: object[], included: object[] }>} every resource
 */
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
