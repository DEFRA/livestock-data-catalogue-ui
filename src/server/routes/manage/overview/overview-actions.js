import { dataAssetHref } from '#/server/common/helpers/data-assets/summaries.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'

const { draft, published, deprecated, retired } = publicationStates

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
