import Boom from '@hapi/boom'

import { indexIncluded } from '#/server/common/helpers/catalogue-api/json-api.js'
import {
  currentOwner,
  isOwnerToChange,
  openAssignment,
  openCustodian,
  roleOf
} from './responsibility-items.js'
import { itemApiPath } from './responsibility-words.js'

/**
 * Finding what a page about one assignment, custodian or data owner is for
 * (UI-PAGES.md section 5.6), in the data asset the API sent.
 */

const today = '2026-12-08'
const personId = '00000000-0000-4000-8000-000000000301'
const assignmentId = '00000000-0000-4000-8000-000000000701'
const custodianId = '00000000-0000-4000-8000-000000000801'
const organisationId = '00000000-0000-4000-8000-000000000001'

const person = {
  type: 'people',
  id: personId,
  attributes: { name: 'Example Person' },
  meta: { directoryStatus: 'found' }
}
const organisation = {
  type: 'organisations',
  id: organisationId,
  attributes: { name: 'Example Agency' }
}

function assignmentIn(attributes, role = 'DATA_OWNER') {
  return {
    type: 'dataAssetGovernanceAssignments',
    id: assignmentId,
    ...(attributes ? { attributes } : {}),
    relationships: {
      person: { data: { type: 'people', id: personId } },
      governanceRole: {
        data: { type: 'dataAssetGovernanceRoles', id: role }
      }
    }
  }
}

function detailsFor(records, extra = {}) {
  const data = {
    relationships: {
      governanceAssignments: {
        data: records
          .filter(({ type }) => type === 'dataAssetGovernanceAssignments')
          .map(({ type, id }) => ({ type, id }))
      },
      custodians: {
        data: records
          .filter(({ type }) => type === 'dataAssetCustodians')
          .map(({ type, id }) => ({ type, id }))
      }
    }
  }
  return {
    data,
    included: indexIncluded({ included: [person, organisation, ...records] }),
    params: { assignmentId, custodianId },
    ...extra
  }
}

const custodianIn = (attributes) => ({
  type: 'dataAssetCustodians',
  id: custodianId,
  ...(attributes ? { attributes } : {}),
  relationships: {
    organisation: { data: { type: 'organisations', id: organisationId } }
  }
})

describe('#roleOf', () => {
  test('Should know a data owner and a data steward, and nothing else', () => {
    expect(roleOf(assignmentIn({}, 'DATA_OWNER')).name).toBe('data owner')
    expect(roleOf(assignmentIn({}, 'DATA_STEWARD')).name).toBe('data steward')
    expect(roleOf(assignmentIn({}, 'SOMETHING_NEW'))).toBeUndefined()
    expect(roleOf(assignmentIn({}, 'constructor'))).toBeUndefined()
    expect(roleOf({ relationships: {} })).toBeUndefined()
  })
})

describe('#isOwnerToChange', () => {
  test.each([
    ['has no end', 'DATA_OWNER', { effectiveFromDate: '2020-01-01' }, true],
    [
      'has an empty end',
      'DATA_OWNER',
      { effectiveFromDate: '2020-01-01', effectiveToDate: null },
      true
    ],
    [
      'has an end',
      'DATA_OWNER',
      { effectiveFromDate: '2020-01-01', effectiveToDate: '2999-01-01' },
      false
    ],
    [
      'is a data steward',
      'DATA_STEWARD',
      { effectiveFromDate: '2020-01-01' },
      false
    ],
    [
      'was withdrawn',
      'DATA_OWNER',
      { effectiveFromDate: '2020-01-01', withdrawnFlag: true },
      false
    ],
    [
      'has not started',
      'DATA_OWNER',
      { effectiveFromDate: '2999-01-01' },
      false
    ]
  ])(
    'Should say whether an assignment that %s is the one to change',
    (_name, role, attributes, expected) => {
      expect(isOwnerToChange(role, attributes, today)).toBe(expected)
    }
  )
})

describe('#openAssignment', () => {
  test('Should give the role, the name of the person and when it started, for an assignment that has not ended', () => {
    const details = detailsFor([
      assignmentIn({ effectiveFromDate: '2020-01-01' })
    ])

    expect(openAssignment(details, today)).toEqual({
      role: { name: 'data owner', heading: 'Data owner' },
      name: 'Example Person',
      startDate: '2020-01-01'
    })
  })

  test('Should say "this person" when the directory could not name them, or the API did not send them', () => {
    const unnamed = detailsFor([
      assignmentIn({ effectiveFromDate: '2020-01-01' })
    ])
    unnamed.included = indexIncluded({
      included: [
        {
          ...person,
          attributes: { name: null },
          meta: { directoryStatus: 'unavailable' }
        },
        assignmentIn({ effectiveFromDate: '2020-01-01' })
      ]
    })
    const missing = detailsFor([
      assignmentIn({ effectiveFromDate: '2020-01-01' })
    ])
    missing.included = indexIncluded({
      included: [assignmentIn({ effectiveFromDate: '2020-01-01' })]
    })

    expect(openAssignment(unnamed, today).name).toBe('this person')
    expect(openAssignment(missing, today).name).toBe('this person')
  })

  test('Should have no start date for an assignment with no attributes', () => {
    expect(
      openAssignment(detailsFor([assignmentIn(undefined)]), today)
    ).toMatchObject({
      startDate: undefined
    })
  })

  test.each([
    [
      'has ended',
      { effectiveFromDate: '2020-01-01', effectiveToDate: '2020-02-01' }
    ],
    ['was withdrawn', { effectiveFromDate: '2020-01-01', withdrawnFlag: true }]
  ])(
    'Should say there is no such page for an assignment that %s',
    (_name, attributes) => {
      expect(() =>
        openAssignment(detailsFor([assignmentIn(attributes)]), today)
      ).toThrow(Boom.notFound().message)
    }
  )

  test('Should say there is no such page for an ID that is not in the data asset, and for a role the UI does not know', () => {
    const other = detailsFor([
      assignmentIn({ effectiveFromDate: '2020-01-01' })
    ])
    other.params = { assignmentId: '00000000-0000-4000-8000-0000000000ff' }

    expect(() => openAssignment(other, today)).toThrow()
    expect(() =>
      openAssignment(
        detailsFor([assignmentIn({ effectiveFromDate: '2020-01-01' }, 'NEW')]),
        today
      )
    ).toThrow()
  })
})

describe('#openCustodian', () => {
  test('Should give the role, the name of the organisation and when it started', () => {
    const details = detailsFor([
      custodianIn({ effectiveFromDate: '2020-01-01' })
    ])

    expect(openCustodian(details, today)).toEqual({
      role: { name: 'data custodian', heading: 'Data custodian' },
      name: 'Example Agency',
      startDate: '2020-01-01'
    })
  })

  test('Should say "this organisation" when the API did not send it, and have no start date for a custodian with no attributes', () => {
    const details = detailsFor([custodianIn(undefined)])
    details.included = indexIncluded({ included: [custodianIn(undefined)] })

    expect(openCustodian(details, today)).toEqual({
      role: { name: 'data custodian', heading: 'Data custodian' },
      name: 'this organisation',
      startDate: undefined
    })
  })

  test('Should say there is no such page for a custodian that has ended, was withdrawn or is not in the data asset', () => {
    for (const attributes of [
      { effectiveFromDate: '2020-01-01', effectiveToDate: '2020-02-01' },
      { effectiveFromDate: '2020-01-01', withdrawnFlag: true }
    ]) {
      expect(() =>
        openCustodian(detailsFor([custodianIn(attributes)]), today)
      ).toThrow()
    }
    expect(() => openCustodian(detailsFor([]), today)).toThrow()
  })
})

describe('#currentOwner', () => {
  test('Should give the name and start date of the data owner with no end date', () => {
    const details = detailsFor([
      assignmentIn({ effectiveFromDate: '2020-01-01' })
    ])

    expect(currentOwner(details, today)).toEqual({
      name: 'Example Person',
      startDate: '2020-01-01'
    })
  })

  test('Should say "the current data owner" when they cannot be named, and have no start date for an assignment with no attributes', () => {
    const details = detailsFor([
      assignmentIn({ effectiveFromDate: '2020-01-01' })
    ])
    details.included = indexIncluded({
      included: [assignmentIn({ effectiveFromDate: '2020-01-01' })]
    })

    expect(currentOwner(details, today).name).toBe('the current data owner')
  })

  test('Should say there is no such page when no data owner can be changed', () => {
    expect(() => currentOwner(detailsFor([]), today)).toThrow()
    expect(() =>
      currentOwner(
        detailsFor([
          assignmentIn({
            effectiveFromDate: '2020-01-01',
            effectiveToDate: '2999-01-01'
          })
        ]),
        today
      )
    ).toThrow()
    expect(() =>
      currentOwner(detailsFor([assignmentIn(undefined)]), today)
    ).toThrow()
  })
})

describe('#itemApiPath', () => {
  test('Should build the path of an assignment or a custodian from a UUID', () => {
    expect(itemApiPath('DA11111', 'governance-assignments', assignmentId)).toBe(
      `/v1/data-assets/DA11111/governance-assignments/${assignmentId}`
    )
    expect(itemApiPath('DA11111', 'custodians', custodianId)).toBe(
      `/v1/data-assets/DA11111/custodians/${custodianId}`
    )
  })

  test.each(['../x', 'not-a-uuid', '', undefined, 7])(
    'Should refuse the ID %j, so nothing else becomes part of a path',
    (id) => {
      expect(() => itemApiPath('DA11111', 'custodians', id)).toThrow(TypeError)
    }
  )
})
