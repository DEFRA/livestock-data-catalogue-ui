import { jsonApiMediaType } from './catalogue-api.js'

/**
 * Organisations, people and their lists as the API sends them, for page tests
 * (UD17). Built in the shape of the pinned contract's examples, with made-up
 * names.
 */

export const ids = {
  agency: '00000000-0000-4000-8000-000000000001',
  department: '00000000-0000-4000-8000-000000000002',
  inspectorate: '00000000-0000-4000-8000-000000000003',
  person: '00000000-0000-4000-8000-000000000301',
  otherPerson: '00000000-0000-4000-8000-000000000302'
}

export const organisationsPath = '/v1/organisations'

/**
 * An organisation resource. Pass `parent: null` for none.
 * @param {object} [options]
 */
export function organisationResource({
  id = ids.agency,
  name = 'Example Agency',
  abbreviatedName = 'EA',
  description,
  website,
  typeCode = 'EXECUTIVE_AGENCY',
  parent = ids.department
} = {}) {
  return {
    type: 'organisations',
    id,
    attributes: {
      name,
      ...(abbreviatedName ? { abbreviatedName } : {}),
      ...(description ? { description } : {}),
      ...(website ? { websiteReference: website } : {})
    },
    relationships: {
      parentOrganisation: {
        data: parent ? { type: 'organisations', id: parent } : null
      },
      organisationType: { data: { type: 'organisationTypes', id: typeCode } }
    },
    links: { self: `${organisationsPath}/${id}` },
    meta: {
      systemCreatedDateTime: '2026-08-01T09:00:00.000Z',
      systemUpdatedDateTime: '2026-08-01T09:00:00.000Z',
      systemRevisionNumber: 1
    }
  }
}

/**
 * A page of a list, as the API sends it.
 * @param {object[]} data - the resources of this page
 * @param {object} [options]
 * @param {string} [options.path]
 * @param {number} [options.page]
 * @param {number} [options.totalPages]
 * @param {number} [options.total]
 * @param {number} [options.size] - the page size the links name
 * @param {object} [options.extra] - more top-level members, such as included
 * @returns {[string, object]} what a stub handler returns
 */
export function listAnswer(
  data,
  {
    path = organisationsPath,
    page = 1,
    totalPages = 1,
    total = data.length,
    size = 10,
    extra = {}
  } = {}
) {
  const link = (number) =>
    `${path}?page%5Bnumber%5D=${number}&page%5Bsize%5D=${size}`
  const body = {
    data,
    ...extra,
    links: {
      self: link(page),
      first: link(1),
      prev: page > 1 ? link(page - 1) : null,
      next: page < totalPages ? link(page + 1) : null,
      last: link(Math.max(totalPages, 1))
    },
    meta: { total, page: { number: page, size, totalPages } }
  }

  return [
    JSON.stringify(body),
    { status: 200, headers: { 'content-type': jsonApiMediaType } }
  ]
}

/**
 * One resource as the API sends it, with its revision as the ETag.
 * @param {object} resource
 * @param {number} revision
 * @param {number} [status]
 * @returns {[string, object]}
 */
export function resourceAnswer(resource, revision, status = 200) {
  return [
    JSON.stringify({ data: resource }),
    {
      status,
      headers: {
        'content-type': jsonApiMediaType,
        ...(revision === null ? {} : { etag: `"${revision}"` })
      }
    }
  ]
}

/**
 * An error as the API sends it, with a member at fault.
 * @param {number} status
 * @param {string} code
 * @param {string} [pointer]
 * @returns {[string, object]}
 */
export function fieldErrorAnswer(status, code, pointer) {
  return [
    JSON.stringify({
      errors: [
        {
          status: String(status),
          code,
          ...(pointer ? { source: { pointer } } : {})
        }
      ]
    }),
    { status, headers: { 'content-type': jsonApiMediaType } }
  ]
}
