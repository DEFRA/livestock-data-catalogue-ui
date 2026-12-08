import {
  relatedId,
  indexIncluded
} from '#/server/common/helpers/catalogue-api/json-api.js'
import {
  materiality,
  materialityOf,
  savingTakesItOut
} from '#/server/common/content/material-members.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import { createRowBuilder } from './answer-rows.js'

/**
 * What a section summary shows (UI-PAGES.md section 5.4): the section's rows,
 * a Change link on each only when the user can change the data asset, and, on
 * a published data asset, what saving a change will do (UD15).
 */

const someMaterialWarning =
  'Changing some of these answers will take this data asset out of the catalogue until you publish it again. Each question tells you if it will.'

const warnings = new Map([
  [materiality.all, savingTakesItOut],
  [materiality.some, someMaterialWarning]
])

/**
 * The warning for a published data asset: when every answer the user can
 * change on the page is material, or only some are. An answer with no link to
 * its question, because the question isn't built or the user can't change it,
 * can't be changed, so it doesn't count. Deprecated and draft data assets have
 * no warning: catalogue users see a deprecated change at once, and a draft is
 * not in the catalogue.
 * @param {string|null} state
 * @param {{ members: string[], changeHref: string|null, isAction?: boolean }[]} rows
 * @returns {string|null}
 */
export function warningFor(state, rows) {
  if (state !== publicationStates.published) {
    return null
  }

  const changeable = rows
    .filter(({ changeHref, isAction }) => changeHref || isAction)
    .map(({ members }) => members)
  return warnings.get(materialityOf(changeable)) ?? null
}

/**
 * @param {object} options
 * @param {import('../manage-sections.js').Section} options.section - a
 * section whose summary is built
 * @param {{ data: object, included?: object[] }} options.document - the data
 * asset the API sent
 * @param {Record<string, Map<string, string>>} options.names - the lists the
 * section's summary named
 * @param {(path: string) => string|null} options.links - from `linksFor`
 * @param {string|null} options.message - the success banner for this page
 * @param {string|null} [options.draftAgain] - the "draft again" notice a
 * save left for this page
 */
export function buildSectionPage({
  section,
  document,
  names,
  links,
  message,
  draftAgain = null
}) {
  const { data } = document
  const spec = section.summary
  const state = relatedId(data, 'publicationState')
  // A retired data asset can't change, and the API says who may change one
  const canChange =
    data.meta?.permissions?.canManage === true &&
    state !== publicationStates.retired
  const rows = spec.rows({
    data,
    included: indexIncluded(document),
    names,
    answerRow: createRowBuilder({ canChange, linkTo: links })
  })
  const title = data.attributes.titleName

  return {
    pageTitle: `${section.title}: ${title}`,
    message,
    draftAgain,
    backHref: manageDataAssetAddress(data.id),
    caption: title,
    heading: section.title,
    warning: warningFor(state, rows),
    rows,
    // Recording a review is a manage page of its own, not for a retired one
    recordReviewHref:
      spec.hasRecordReview && canChange ? links('review/record') : null,
    returnHref: manageDataAssetAddress(data.id),
    returnText: `Return to ${title}`
  }
}
