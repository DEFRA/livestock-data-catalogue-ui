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

/**
 * Data assets and a backend for the change history page (UI-PAGES.md section
 * 5.17), as a manager reads them (UD17). Made-up data only: the names are of
 * no one.
 */

export const base = `/manage/data-assets/${identifier}`
export const historyAddress = `${base}/history`
export const changesPath = `${dataAssetPath}/changes`

const changeId = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

/**
 * An entry of the change history, as the API sends it.
 * @param {object} [options]
 * @param {number} [options.number] - makes its ID
 * @param {string} [options.code] - the kind of change
 * @param {string} [options.role]
 * @param {string|null} [options.name] - null when the directory couldn't give
 * it
 * @param {string} [options.status] - found, notFound or unavailable
 * @param {string} [options.at] - when it was saved
 * @param {object[]} [options.attributes] - changed members: `attributeName`,
 * `previousValue` and `newValue`
 * @param {object[]} [options.items] - changed list items: `memberName`,
 * `changeKindCode`, `itemName` and maybe `attributeChanges`
 */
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

/** The change an update frequency has, as the plan's example says it */
export const updateFrequencyChange = {
  attributeName: 'updateFrequency',
  previousValue: 'Weekly',
  newValue: 'Daily'
}

/**
 * The API's answer to a page of the history.
 * @param {object[]} entries - from `changeEntry`
 * @param {object} [options]
 * @param {number} [options.page]
 * @param {number} [options.totalPages]
 * @param {number} [options.total]
 * @returns {[string, object]}
 */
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

/**
 * Stubs the backend for the change history. The state it returns is a plain
 * object a test can change: `state.document` is what GET answers, `state.entries`
 * the entries of the page, `state.totalPages` how many pages there are, and
 * `state.reads` the page numbers the history was asked for, in order.
 * @param {object} [options]
 * @param {object} [options.document] - a published data asset the user manages
 * @param {object[]} [options.entries]
 * @param {number} [options.totalPages]
 * @param {string[]} [options.roles]
 * @param {Record<string, (request: Request) => unknown>} [options.overrides]
 */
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
