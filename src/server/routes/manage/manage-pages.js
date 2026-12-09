import { uuidPattern } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { manageDataAssetAddress } from './manage-paths.js'
import { sectionForPath, sections } from './manage-sections.js'

// A part of a page's address that stands for an ID, such as {assignmentId}
const parameterPattern = /^\{(\w{1,32})\}$/

/**
 * One part of an address: as it is, or the ID that a part in braces stands
 * for, which must be a UUID so nothing else can become part of an address.
 */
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

/**
 * The manage pages that are built, and the ones that are not yet (UI-PAGES.md
 * section 5). A link to a page is shown only when its page is built, so a
 * manage page never links to "Page not found" while later pull requests add
 * the question pages, responsibility, distributions, publishing and history.
 * A user never sees a link that leads nowhere, and never sees an action the
 * page for it can't do yet.
 *
 * This lists the pages that are not section summaries. The section summaries
 * are in the table of sections (manage-sections.js), which also says whether
 * each is built, so a section has one entry, not two; `isPageBuilt` and
 * `linkToPage` look in both.
 *
 * Each page is an address after the manage address. The pull request that
 * builds a page changes that entry's `isBuilt` to true, and registers the
 * route. A test fails if a built page has no route, if a page that is not
 * built has one, or if a route is in neither list.
 * @typedef {object} ManagePage
 * @property {string} path - after the manage address, for example
 * `about/title`
 * @property {boolean} isBuilt - whether the page exists
 * @property {string} pullRequest - the plan item that builds it
 */

function page(pullRequest, isBuilt, ...paths) {
  return paths.map((path) => ({ path, isBuilt, pullRequest }))
}

/** @type {ManagePage[]} */
export const managePages = [
  // The preview of the catalogue page (section 5.12)
  ...page('U14', true, 'preview'),
  // The questions that describe the data asset (section 5.5)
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
  // Who is responsible (section 5.6). The summary is in the table of sections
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
  // Distributions (section 5.7). The summary is in the table of sections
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
  // The information asset and related resources (sections 5.8 and 5.9)
  ...page('U18', true, 'information-asset/choose', 'information-asset/add'),
  // Related resources (section 5.9). The summary is in the table of sections
  ...page(
    'U18',
    true,
    'related-resources/add',
    'related-resources/add/data-asset',
    'related-resources/add/web-address',
    'related-resources/{relationshipId}/remove'
  ),
  // Check and publish (sections 5.10 and 5.11)
  ...page('U19', true, 'publish', 'published'),
  // Record a review, and the actions that change the publication state
  // (sections 5.13 to 5.16), and the outcome pages two of them end on
  // (section 5.19). The page that says a draft was deleted is at
  // /manage/data-assets/deleted, which no data asset has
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
  // The change history (section 5.17)
  ...page('U21', false, 'history')
]

/**
 * Whether a page, or a section summary, is built.
 * @param {string} path - after the manage address
 * @param {ManagePage[]} [pages] - for tests
 * @param {import('./manage-sections.js').Section[]} [sectionTable] - for tests
 * @returns {boolean}
 */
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

/**
 * The address of a manage page, or `null` when the page is not built, so the
 * page leaves the link out.
 * @param {string} identifier - a data asset's identifier
 * @param {string} path - after the manage address. A part in braces is an ID
 * inside the data asset, such as `responsibility/assignments/{assignmentId}/end`
 * @param {ManagePage[]} [pages] - for tests
 * @param {import('./manage-sections.js').Section[]} [sectionTable] - for tests
 * @param {Record<string, string>} [params] - the IDs the braces stand for,
 * each checked as a UUID
 * @returns {string|null}
 */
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

/**
 * Makes a function that gives a page's address, or `null`, for one data asset.
 * @param {string} identifier
 * @param {ManagePage[]} [pages] - for tests
 * @param {import('./manage-sections.js').Section[]} [sectionTable] - for tests
 * @returns {(path: string, params?: Record<string, string>) => string|null}
 */
export function linksFor(
  identifier,
  pages = managePages,
  sectionTable = sections
) {
  return (path, params) =>
    linkToPage(identifier, path, pages, sectionTable, params)
}
