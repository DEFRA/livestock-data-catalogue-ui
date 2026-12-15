import { uuidPattern } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { manageDataAssetAddress } from './manage-paths.js'
import { sectionForPath, sections } from './manage-sections.js'

const parameterPattern = /^\{(\w{1,32})\}$/

function segmentOf(segment, params) {
  const name = parameterPattern.exec(segment)?.[1]
  if (name === undefined) {
    return segment
  }

  const id = Object.hasOwn(params, name) ? params[name] : undefined
  if (typeof id !== 'string' || !uuidPattern.test(id)) {
    throw new TypeError(`The address needs a UUID for ${name}`)
  }
  return id
}

function page(pullRequest, isBuilt, ...paths) {
  return paths.map((path) => ({ path, isBuilt, pullRequest }))
}

export const managePages = [
  ...page('U14', true, 'preview'),
  ...page(
    'U15',
    true,
    'about/title',
    'about/description',
    'about/type',
    'about/domain',
    'about/version'
  ),
  ...page(
    'U15',
    true,
    'classification/categories',
    'classification/keywords',
    'classification/jurisdictions'
  ),
  ...page(
    'U15',
    true,
    'status/lifecycle',
    'status/update-frequency',
    'access-and-provenance/access-rights',
    'access-and-provenance/provenance',
    'access-and-provenance/creator'
  ),
  ...page(
    'U15',
    true,
    'dates/created',
    'dates/last-changed',
    'dates/valid',
    'dates/coverage',
    'dates/area',
    'review/frequency'
  ),
  ...page(
    'U16',
    true,
    'responsibility/delivery-group',
    'responsibility/data-owner/add',
    'responsibility/data-steward/add',
    'responsibility/data-custodian/add',
    'responsibility/change-data-owner',
    'responsibility/assignments/{assignmentId}/end',
    'responsibility/assignments/{assignmentId}/withdraw',
    'responsibility/custodians/{custodianId}/end',
    'responsibility/custodians/{custodianId}/withdraw'
  ),
  ...page(
    'U17',
    true,
    'distributions/add',
    'distributions/{distributionId}/name',
    'distributions/{distributionId}/type',
    'distributions/{distributionId}/access-method',
    'distributions/{distributionId}/format',
    'distributions/{distributionId}/authentication',
    'distributions/{distributionId}/licence',
    'distributions/{distributionId}/addresses',
    'distributions/{distributionId}/data-service',
    'distributions/{distributionId}/add-data-service',
    'distributions/{distributionId}/version-and-size',
    'distributions/{distributionId}/remove'
  ),
  ...page('U18', true, 'information-asset/choose', 'information-asset/add'),
  ...page(
    'U18',
    true,
    'related-resources/add',
    'related-resources/add/data-asset',
    'related-resources/add/web-address',
    'related-resources/{relationshipId}/remove'
  ),
  ...page('U19', true, 'publish', 'published'),
  ...page(
    'U20',
    true,
    'review/record',
    'deprecate',
    'retire',
    'delete',
    'deprecated',
    'retired'
  ),
  ...page('U21', true, 'history')
]

export function isPageBuilt(
  path,
  pages = managePages,
  sectionTable = sections
) {
  return (
    sectionForPath(path, sectionTable)?.isBuilt === true ||
    pages.some((entry) => entry.path === path && entry.isBuilt)
  )
}

export function linkToPage(
  identifier,
  path,
  pages = managePages,
  sectionTable = sections,
  params = {}
) {
  return isPageBuilt(path, pages, sectionTable)
    ? manageDataAssetAddress(
        identifier,
        ...path.split('/').map((segment) => segmentOf(segment, params))
      )
    : null
}

export function linksFor(
  identifier,
  pages = managePages,
  sectionTable = sections
) {
  return (path, params) =>
    linkToPage(identifier, path, pages, sectionTable, params)
}
