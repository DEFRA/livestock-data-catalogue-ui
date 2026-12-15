import { jsonApiMediaType } from './catalogue-api.js'

export const ids = {
  agency: '00000000-0000-4000-8000-000000000001',
  department: '00000000-0000-4000-8000-000000000002',
  inspectorate: '00000000-0000-4000-8000-000000000003',
  deliveryGroup: '00000000-0000-4000-8000-000000000101',
  otherDeliveryGroup: '00000000-0000-4000-8000-000000000102',
  person: '00000000-0000-4000-8000-000000000301',
  otherPerson: '00000000-0000-4000-8000-000000000302'
}

export const organisationsPath = '/v1/organisations'
export const deliveryGroupsPath = '/v1/delivery-groups'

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

export function deliveryGroupResource({
  id = ids.deliveryGroup,
  name = 'Example Delivery Group',
  description,
  organisation = ids.agency
} = {}) {
  return {
    type: 'deliveryGroups',
    id,
    attributes: { name, ...(description ? { description } : {}) },
    relationships: {
      organisation: { data: { type: 'organisations', id: organisation } }
    },
    links: { self: `${deliveryGroupsPath}/${id}` },
    meta: {
      systemCreatedDateTime: '2026-08-01T09:00:00.000Z',
      systemUpdatedDateTime: '2026-08-01T09:00:00.000Z',
      systemRevisionNumber: 1
    }
  }
}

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

export function personResource({
  id = ids.person,
  name = 'Example Person',
  email = 'example.person@example.gov.uk',
  organisation = ids.agency,
  status = 'found'
} = {}) {
  return {
    type: 'people',
    id,
    attributes: {
      entraObjectId: '00000000-0000-4000-8000-0000000009ff',
      name: status === 'found' ? name : null,
      emailAddressReference: status === 'found' ? email : null
    },
    relationships: {
      organisation: { data: { type: 'organisations', id: organisation } }
    },
    links: { self: `/v1/people/${id}` },
    meta: {
      systemCreatedDateTime: '2026-08-01T09:00:00.000Z',
      systemUpdatedDateTime: '2026-08-01T09:00:00.000Z',
      systemRevisionNumber: 1,
      directoryStatus: status
    }
  }
}

export function directoryUserResource({
  id = 'aaaaaaaa-0000-4000-8000-000000000002',
  name = 'Example Person',
  email = 'example.person@example.gov.uk'
} = {}) {
  return {
    type: 'directoryUsers',
    id,
    attributes: {
      name,
      ...(email ? { emailAddressReference: email } : {})
    }
  }
}

export function directoryAnswer(users) {
  return [
    JSON.stringify({ data: users, meta: { total: users.length } }),
    { status: 200, headers: { 'content-type': jsonApiMediaType } }
  ]
}

export function referenceValueResource(type, attributes) {
  return {
    type,
    id: attributes.code,
    attributes,
    meta: { systemCreatedDateTime: '2026-08-01T09:00:00.000Z' }
  }
}

export function referenceListAnswer(values) {
  return [
    JSON.stringify({ data: values, meta: { total: values.length } }),
    {
      status: 200,
      headers: {
        'content-type': jsonApiMediaType,
        'cache-control': 'public, max-age=300'
      }
    }
  ]
}
