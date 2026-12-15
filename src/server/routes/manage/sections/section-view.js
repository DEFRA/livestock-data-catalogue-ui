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

const someMaterialWarning =
  'Changing some of these answers will take this data asset out of the catalogue until you publish it again. Each question tells you if it will.'

const warnings = new Map([
  [materiality.all, savingTakesItOut],
  [materiality.some, someMaterialWarning]
])

export function warningFor(state, rows) {
  if (state !== publicationStates.published) {
    return null
  }

  const changeable = rows
    .filter(({ changeHref, isAction }) => changeHref || isAction)
    .map(({ members }) => members)
  return warnings.get(materialityOf(changeable)) ?? null
}

export function buildSectionPage({
  section,
  document,
  names,
  links,
  message,
  draftAgain
}) {
  const { data } = document
  const spec = section.summary
  const state = relatedId(data, 'publicationState')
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
    recordReviewHref:
      spec.hasRecordReview && canChange ? links('review/record') : null,
    returnHref: manageDataAssetAddress(data.id),
    returnText: `Return to ${title}`
  }
}
