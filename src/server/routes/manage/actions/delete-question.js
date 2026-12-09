import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { defineQuestion } from '../questions/definitions/question-helpers.js'
import { yes } from '../questions/fields/yes-no-field.js'
import { manageAddress } from '../manage-paths.js'
import {
  linkedDraftRefusal,
  publishedRefusal,
  stateRefusal
} from './action-refusals.js'
import { outcomeKinds, rememberOutcome } from './outcome-state.js'

/**
 * Deleting a draft that has never been published (UI-PAGES.md section 5.16,
 * journeys 2 and 3 criterion 14): a question page that asks the user to confirm,
 * with the warning button, because it can't be undone and its identifier is
 * never used again. "No" returns to the overview. "Yes" ends on the outcome page,
 * which the identifier is in the session for, not the address.
 *
 * A draft that other data assets link to can't be deleted (D42). Only the delete
 * itself tells the UI, because the user may not see the data assets that link to
 * it, so the refusal is a page after "Yes".
 */

export const deletedAddress = `${manageAddress}/deleted`

function wordsFor(title) {
  return `Are you sure you want to delete ${title}?`
}

function confirmField(title) {
  return {
    type: 'yesNo',
    member: 'confirm',
    question: wordsFor(title),
    // The question names the data asset, whose title can be one long word
    hasUserText: true,
    messages: { REQUIRED: `Select yes if you want to delete ${title}` }
  }
}

export const deleteQuestion = defineQuestion({
  path: 'delete',
  heading: wordsFor('this data asset'),
  hasNoSavingNotice: true,
  hasSavedAnswers: false,
  requiredPermission: 'canDelete',
  submitText: 'Delete data asset',
  submitClasses: 'govuk-button--warning',
  savedAction: 'data-asset-deleted',
  isSaveNeeded: ({ confirm }) => confirm === yes,
  refusals: {
    DRAFT_IS_LINKED: linkedDraftRefusal,
    PUBLISHED_CANNOT_BE_DELETED: publishedRefusal,
    INVALID_STATE_CHANGE: stateRefusal('delete'),
    // No saved answers to name, so a change someone else made is a page
    REVISION_MISMATCH: stateRefusal('delete')
  },
  fields: [confirmField('this data asset')],
  resolve: ({ data }) => ({
    heading: wordsFor(data.attributes.titleName),
    fields: [confirmField(data.attributes.titleName)]
  }),
  // Deleting answers 204, with nothing to say, so the draft's own identifier is
  // what the log keeps
  save: (identifier) => ({
    method: 'delete',
    path: dataAssetPath(identifier),
    type: 'dataAssets',
    id: identifier
  }),
  afterSaved({ request, context }) {
    rememberOutcome(request, {
      kind: outcomeKinds.deleted,
      identifier: context.identifier
    })
  },
  // "No" leaves everything as it is, at the overview
  goesTo: ({ answers }) => (answers.confirm === yes ? deletedAddress : null)
})
