import { dataAssetHref } from '#/server/common/helpers/data-assets/summaries.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'

/**
 * The "Manage this data asset" links of the overview (UI-PAGES.md section
 * 5.3), for each publication state, in the order the plan gives them, and who
 * may use each: `meta.permissions` decides (UD2). A link to a page that isn't
 * built yet is left out (see manage-pages.js).
 */

const { draft, published, deprecated, retired } = publicationStates

/**
 * - `path`: the page after the manage address, which must be built
 * - `permission`: the `meta.permissions` flag that allows it, if any
 * - `isCatalogue`: a link to the data asset in the catalogue, which is built
 */
const actions = {
  review: { text: 'Record a review', path: 'review/record' },
  deprecate: {
    text: 'Deprecate this data asset',
    path: 'deprecate',
    permission: 'canDeprecate'
  },
  retireDraft: {
    text: 'Retire this draft',
    path: 'retire',
    permission: 'canRetire'
  },
  retire: {
    text: 'Retire this data asset',
    path: 'retire',
    permission: 'canRetire'
  },
  delete: {
    text: 'Delete this draft',
    path: 'delete',
    permission: 'canDelete'
  },
  history: { text: 'View change history', path: 'history' },
  catalogue: { text: 'View in the catalogue', isCatalogue: true },
  preview: { text: 'Preview the catalogue page', path: 'preview' }
}

const actionsByState = new Map([
  [draft, ['review', 'retireDraft', 'delete', 'history', 'preview']],
  [
    published,
    ['review', 'deprecate', 'retire', 'history', 'catalogue', 'preview']
  ],
  [deprecated, ['review', 'catalogue', 'retire', 'history', 'preview']],
  [retired, ['history', 'preview']]
])

function isAllowed({ permission }, permissions) {
  return permission === undefined || permissions[permission] === true
}

/**
 * @param {object} options
 * @param {string|null} options.state - the publication state's code
 * @param {string} options.identifier
 * @param {Record<string, boolean>} options.permissions - `meta.permissions`
 * @param {(path: string) => string|null} options.links - from `linksFor`
 * @returns {{ text: string, href: string }[]} the links the user may use, for
 * pages that exist
 */
export function buildManageActions({ state, identifier, permissions, links }) {
  return (actionsByState.get(state) ?? [])
    .map((name) => actions[name])
    .filter((action) => isAllowed(action, permissions))
    .map((action) => ({
      text: action.text,
      href: action.isCatalogue ? dataAssetHref(identifier) : links(action.path)
    }))
    .filter(({ href }) => href !== null)
}
