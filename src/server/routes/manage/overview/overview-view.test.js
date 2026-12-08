import { buildManageActions } from './overview-actions.js'
import { buildOverviewPage } from './overview-view.js'
import { workOutTaskStatuses } from './task-list.js'

const names = {
  publicationStates: new Map([['DRAFT', 'Draft']]),
  lifecycleStates: new Map()
}
const links = () => null

function pageFor(document) {
  return buildOverviewPage({
    document,
    progress: workOutTaskStatuses(document.data, []),
    names,
    links,
    today: '2026-12-08',
    message: null
  })
}

function document({ state, meta, included } = {}) {
  return {
    data: {
      id: 'DA11111',
      attributes: { titleName: 'Example' },
      relationships: {
        publicationState: state
          ? { data: { type: 'publicationStates', id: state } }
          : { data: null },
        governanceAssignments: {
          data: [{ type: 'dataAssetGovernanceAssignments', id: 'a' }]
        }
      },
      ...(meta ? { meta } : {})
    },
    included
  }
}

describe('#buildOverviewPage for what the API leaves out', () => {
  test('Should show nothing about the state, and no links, for a state it does not know, rather than guess', () => {
    const page = pageFor(document({ state: 'SOMETHING_NEW' }))

    expect(page.paragraphs).toEqual([])
    expect(page.warning).toBeNull()
    expect(page.inset).toBeNull()
    expect(page.actions).toEqual([])
    expect(page.stateTag.text).toBe('State not available')
  })

  test('Should read a data asset with no publication state and no permissions', () => {
    const page = pageFor(document())

    expect(page.stateTag.text).toBe('State not available')
    expect(page.actions).toEqual([])
  })

  test('Should tell a data steward to ask for a data owner when an assignment has no dates, because it is not current', () => {
    const page = pageFor(
      document({
        state: 'DRAFT',
        meta: { permissions: { canManage: true } },
        included: [
          {
            type: 'dataAssetGovernanceAssignments',
            id: 'a',
            relationships: {
              governanceRole: {
                data: { type: 'dataAssetGovernanceRoles', id: 'DATA_OWNER' }
              }
            }
          }
        ]
      })
    )

    expect(page.inset).toContain('You need a data owner')
  })
})

describe('#buildManageActions', () => {
  test('Should give no links for a state it does not know', () => {
    expect(
      buildManageActions({
        state: 'SOMETHING_NEW',
        identifier: 'DA11111',
        permissions: { canManage: true },
        links: () => '/x'
      })
    ).toEqual([])
  })

  test('Should leave out a link whose permission is not exactly true', () => {
    const actions = buildManageActions({
      state: 'PUBLISHED',
      identifier: 'DA11111',
      permissions: { canDeprecate: 'yes', canRetire: 1 },
      links: (path) => `/${path}`
    })

    expect(actions.map(({ text }) => text)).not.toContain(
      'Deprecate this data asset'
    )
    expect(actions.map(({ text }) => text)).not.toContain(
      'Retire this data asset'
    )
  })
})
