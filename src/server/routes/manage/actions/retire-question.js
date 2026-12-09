import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { relatedId } from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetActionDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import {
  dateMessages,
  defineQuestion
} from '../questions/definitions/question-helpers.js'
import { stateRefusal } from './action-refusals.js'
import { outcomeKinds, rememberOutcome } from './outcome-state.js'

/**
 * Retiring a data asset (UI-PAGES.md section 5.15, journeys 2 and 3 criteria 14
 * and 21): it is no longer in the catalogue, and can't change or be published
 * again, so the button is the warning button. A published or deprecated data
 * asset can say when its data was deleted, as an optional date (the prototype
 * asked "Has the data been deleted?" first, then revealed the date, which the
 * Radios guidance says to put on the next page when the related question has
 * more than one part). A draft has no deletion date. It ends on its outcome
 * page.
 */

const deletionDateName = 'the date the data was deleted'

const deletionDateField = {
  type: 'date',
  member: 'deletionDate',
  label: 'When was the data deleted? (optional)',
  dateName: deletionDateName,
  hint: 'Leave this blank if the data has not been deleted – for example, 27 3 2024',
  messages: dateMessages(deletionDateName, false)
}

export const retireQuestion = defineQuestion({
  path: 'retire',
  heading: 'Retire',
  hasOwnHeading: true,
  hasNoSavingNotice: true,
  hasSavedAnswers: false,
  requiredPermission: 'canRetire',
  submitText: 'Retire data asset',
  submitClasses: 'govuk-button--warning',
  savedAction: 'data-asset-retired',
  intro: {
    warning:
      'Catalogue users will no longer be able to find or see this data asset. You cannot publish it again.'
  },
  refusals: {
    INVALID_STATE_CHANGE: stateRefusal('retire'),
    // No saved answers to name, so a change someone else made is a page
    REVISION_MISMATCH: stateRefusal('retire')
  },
  fields: [deletionDateField],
  // A draft has no data to have deleted, so no date to ask for
  resolve: ({ data }) => ({
    heading: `Retire ${data.attributes.titleName}`,
    fields:
      relatedId(data, 'publicationState') === publicationStates.draft
        ? []
        : [deletionDateField]
  }),
  save: (identifier) => ({
    method: 'post',
    path: dataAssetPath(identifier, 'retirements'),
    type: 'retirements',
    // A date left blank is left out: a retirement has no old date to remove
    leavesOutBlanks: true,
    schema: dataAssetActionDocument
  }),
  afterSaved({ request, context }) {
    rememberOutcome(request, {
      kind: outcomeKinds.retired,
      identifier: context.identifier
    })
  },
  goesTo: ({ links }) => links('retired')
})
