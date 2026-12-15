import { stubBackend } from './catalogue-api.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  identifier
} from './manage-data-asset.js'
import { manageHandlers, publicationStatesAnswer } from './manage.js'
import { listAnswer } from './records.js'

export const base = `/manage/data-assets/${identifier}`
export const historyAddress = `${base}/history`
export const changesPath = `${dataAssetPath}/changes`

const changeId = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

export function changeEntry({
  number = 1,
  code = 'CHANGED',
  role = 'DATA_STEWARD',
  name = 'Example Steward',
  status = 'found',
  at = '2026-11-25T10:38:00.000Z',
  attributes = [],
  items = []
} = {}) {
  return {
    type: 'dataAssetChanges',
    id: changeId(number),
    attributes: {
      changeTypeCode: code,
      madeByRoleCode: role,
      madeByName: name,
      attributeChanges: attributes,
      itemChanges: items
    },
    relationships: {
      dataAsset: { data: { type: 'dataAssets', id: identifier } }
    },
    meta: { systemCreatedDateTime: at, madeByDirectoryStatus: status }
  }
}

export const updateFrequencyChange = {
  attributeName: 'updateFrequency',
  previousValue: 'Weekly',
  newValue: 'Daily'
}

export function changesAnswer(
  entries,
  { page = 1, totalPages = 1, total = entries.length } = {}
) {
  return listAnswer(entries, {
    path: changesPath,
    page,
    totalPages,
    total
  })
}

export function stubHistoryApi({
  document = completeDocument({ state: 'PUBLISHED' }),
  entries = [changeEntry()],
  totalPages = 1,
  roles = ['DataSteward'],
  overrides = {}
} = {}) {
  const state = { document, entries, totalPages, reads: [] }

  stubBackend(
    manageHandlers(
      {
        [`GET ${dataAssetPath}`]: () => dataAssetAnswer(state.document),
        [`GET ${checksPath}`]: () => checksAnswer(),
        'GET /v1/publication-states': () => publicationStatesAnswer(),
        [`GET ${changesPath}`]: (request) => {
          const page = Number(
            new URL(request.url).searchParams.get('page[number]') ?? 1
          )
          state.reads.push(page)
          return changesAnswer(state.entries, {
            page,
            totalPages: state.totalPages
          })
        },
        ...overrides
      },
      { roles }
    )
  )

  return state
}
