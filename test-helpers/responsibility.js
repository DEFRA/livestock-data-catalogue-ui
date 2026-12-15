import { stubBackend, jsonApiMediaType } from './catalogue-api.js'
import { createBrowser } from './browser.js'
import { queryOf } from './catalogue-stubs.js'
import {
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  identifier
} from './manage-data-asset.js'
import { manageHandlers } from './manage.js'
import {
  deliveryGroupResource,
  ids,
  listAnswer,
  organisationResource,
  personResource
} from './records.js'

export const base = `/manage/data-assets/${identifier}`
export const responsibilityAddress = `${base}/responsibility`
export const assignmentsPath = `${dataAssetPath}/governance-assignments`
export const custodiansPath = `${dataAssetPath}/custodians`
export const ownerChangesPath = `${dataAssetPath}/data-owner-changes`

const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

export const people = Object.freeze({
  owner: id(1201),
  steward: id(1202),
  otherSteward: id(1203),
  newcomer: id(1204)
})
export const records = Object.freeze({
  ownerAssignment: id(1301),
  stewardAssignment: id(1302),
  previousAssignment: id(1303),
  futureAssignment: id(1304),
  withdrawnAssignment: id(1305),
  custodian: id(1401),
  previousCustodian: id(1402)
})
export const organisations = Object.freeze({
  agency: ids.agency,
  custodian: id(1501),
  other: id(1502)
})

const roleLink = (code) => ({
  data: { type: 'dataAssetGovernanceRoles', id: code }
})
const organisationLink = (organisationId) => ({
  data: { type: 'organisations', id: organisationId }
})

export function assignment({
  id: assignmentId,
  person,
  role,
  from = '2020-01-01',
  to,
  isWithdrawn = false
}) {
  return {
    type: 'dataAssetGovernanceAssignments',
    id: assignmentId,
    attributes: {
      effectiveFromDate: from,
      ...(to ? { effectiveToDate: to } : {}),
      withdrawnFlag: isWithdrawn
    },
    relationships: {
      person: { data: { type: 'people', id: person } },
      governanceRole: roleLink(role)
    }
  }
}

export function custodian({
  id: custodianId,
  organisation,
  from = '2020-01-01',
  to,
  isWithdrawn = false
}) {
  return {
    type: 'dataAssetCustodians',
    id: custodianId,
    attributes: {
      effectiveFromDate: from,
      ...(to ? { effectiveToDate: to } : {}),
      withdrawnFlag: isWithdrawn
    },
    relationships: { organisation: organisationLink(organisation) }
  }
}

export function included(person) {
  return personResource({
    id: person.id,
    name: person.name,
    email: person.email,
    organisation: person.organisation ?? organisations.agency,
    status: person.status ?? 'found'
  })
}

const knownPeople = [
  { id: people.owner, name: 'Example Owner', email: 'owner@example.gov.uk' },
  {
    id: people.steward,
    name: 'Example Steward',
    email: 'steward@example.gov.uk'
  },
  {
    id: people.otherSteward,
    name: 'Example Other Steward',
    email: 'other.steward@example.gov.uk'
  },
  {
    id: people.newcomer,
    name: 'Example Newcomer',
    email: 'newcomer@example.gov.uk'
  }
]

export const defaultAssignments = () => [
  assignment({
    id: records.ownerAssignment,
    person: people.owner,
    role: 'DATA_OWNER'
  }),
  assignment({
    id: records.stewardAssignment,
    person: people.steward,
    role: 'DATA_STEWARD'
  }),
  assignment({
    id: records.previousAssignment,
    person: people.otherSteward,
    role: 'DATA_STEWARD',
    from: '2018-01-01',
    to: '2019-12-31'
  }),
  assignment({
    id: records.futureAssignment,
    person: people.newcomer,
    role: 'DATA_STEWARD',
    from: '2999-01-01'
  }),
  assignment({
    id: records.withdrawnAssignment,
    person: people.newcomer,
    role: 'DATA_OWNER',
    from: '2021-01-01',
    isWithdrawn: true
  })
]

export const defaultCustodians = () => [
  custodian({ id: records.custodian, organisation: organisations.custodian }),
  custodian({
    id: records.previousCustodian,
    organisation: organisations.other,
    from: '2017-01-01',
    to: '2018-12-31'
  })
]

const administrator = {
  canManage: true,
  canAssignRoles: true,
  canPublish: false,
  canDeprecate: false,
  canRetire: false,
  canDelete: false
}

export function responsibilityDocument({
  state = 'DRAFT',
  permissions = administrator,
  assignments = defaultAssignments(),
  custodians = defaultCustodians(),
  hasDeliveryGroup = true
} = {}) {
  const document = completeDocument({ state })
  const { relationships } = document.data
  document.data.meta.permissions = permissions
  relationships.governanceAssignments = {
    data: assignments.map(({ type, id: recordId }) => ({ type, id: recordId }))
  }
  relationships.custodians = {
    data: custodians.map(({ type, id: recordId }) => ({ type, id: recordId }))
  }
  relationships.deliveryGroup = hasDeliveryGroup
    ? { data: { type: 'deliveryGroups', id: ids.deliveryGroup } }
    : { data: null }

  const dropped = new Set([
    'dataAssetGovernanceAssignments',
    'dataAssetCustodians',
    'people',
    'deliveryGroups'
  ])
  document.included = [
    ...document.included.filter(({ type }) => !dropped.has(type)),
    ...(hasDeliveryGroup
      ? [
          deliveryGroupResource({
            id: ids.deliveryGroup,
            name: 'Example Delivery Group'
          })
        ]
      : []),
    ...knownPeople.map(included),
    ...assignments,
    ...custodians,
    organisationResource({
      id: organisations.custodian,
      name: 'Example Custodian Agency'
    }),
    organisationResource({
      id: organisations.other,
      name: 'Example Former Custodian'
    })
  ]
  return document
}

export function governanceAnswer({
  type,
  id: recordId,
  returnedToDraft = false,
  status = 201,
  revision = 4
}) {
  return [
    JSON.stringify({
      data: { type, id: recordId, attributes: {}, relationships: {} },
      meta: { returnedToDraft }
    }),
    {
      status,
      headers: { 'content-type': jsonApiMediaType, etag: `"${revision}"` }
    }
  ]
}

const everyone = knownPeople
const newRecordId = id(1999)

function peopleAnswer(request, list) {
  const query = queryOf(request)
  const page = Number(query.get('page[number]') ?? 1)
  const size = Number(query.get('page[size]'))

  return listAnswer(list.slice((page - 1) * size, page * size), {
    path: '/v1/people',
    page,
    size,
    total: list.length,
    totalPages: Math.ceil(list.length / size),
    extra: {
      included: [
        organisationResource({ id: ids.agency, name: 'Example Agency' })
      ]
    }
  })
}

export function stubResponsibilityApi({
  document = responsibilityDocument(),
  revision = 3,
  roles = ['Administrator'],
  registered,
  overrides = {},
  answer,
  returnedToDraft = false
} = {}) {
  const state = { document, revision, requests: [] }
  const list =
    registered ??
    everyone.map((person) =>
      personResource({
        id: person.id,
        name: person.name,
        email: person.email
      })
    )

  function change(path, method, type) {
    return [
      `${method} ${path}`,
      async (request) => {
        state.requests.push({
          method,
          path,
          document: await request.json(),
          ifMatch: request.headers.get('if-match')
        })
        return answer
          ? answer(request, state)
          : governanceAnswer({
              type,
              id: method === 'POST' ? newRecordId : path.split('/').at(-1),
              returnedToDraft,
              status: method === 'POST' ? 201 : 200
            })
      }
    ]
  }

  const itemChanges = [
    ...document.included
      .filter(({ type }) => type === 'dataAssetGovernanceAssignments')
      .map((record) =>
        change(
          `${assignmentsPath}/${record.id}`,
          'PATCH',
          'dataAssetGovernanceAssignments'
        )
      ),
    ...document.included
      .filter(({ type }) => type === 'dataAssetCustodians')
      .map((record) =>
        change(`${custodiansPath}/${record.id}`, 'PATCH', 'dataAssetCustodians')
      )
  ]

  stubBackend(
    manageHandlers(
      {
        [`GET ${dataAssetPath}`]: () =>
          dataAssetAnswer(state.document, state.revision),
        [`PATCH ${dataAssetPath}`]: async (request) => {
          state.requests.push({
            method: 'PATCH',
            path: dataAssetPath,
            document: await request.json(),
            ifMatch: request.headers.get('if-match')
          })
          return answer
            ? answer(request, state)
            : [
                JSON.stringify({
                  ...state.document,
                  meta: { returnedToDraft }
                }),
                {
                  status: 200,
                  headers: {
                    'content-type': jsonApiMediaType,
                    etag: '"4"'
                  }
                }
              ]
        },
        ...Object.fromEntries([
          change(assignmentsPath, 'POST', 'dataAssetGovernanceAssignments'),
          change(custodiansPath, 'POST', 'dataAssetCustodians'),
          change(ownerChangesPath, 'POST', 'dataAssetGovernanceAssignments'),
          ...itemChanges
        ]),
        'GET /v1/people': (request) => peopleAnswer(request, list),
        ...overrides
      },
      { roles }
    )
  )

  return state
}

export function dateBoxes(name, day, month, year) {
  return {
    [`${name}-day`]: day,
    [`${name}-month`]: month,
    [`${name}-year`]: year
  }
}

export async function submitForm(
  server,
  address,
  fields,
  { browser, auth } = {}
) {
  const user =
    browser ??
    (auth === undefined ? createBrowser(server) : createBrowser(server, auth))
  await user.get(address)
  const result = await user.post(address, { revision: '3', ...fields })

  return { ...result, browser: user }
}
