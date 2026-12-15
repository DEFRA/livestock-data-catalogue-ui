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

export const deletedAddress = `${manageAddress}/deleted`

function wordsFor(title) {
  return `Are you sure you want to delete ${title}?`
}

function confirmField(title) {
  return {
    type: 'yesNo',
    member: 'confirm',
    question: wordsFor(title),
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
    REVISION_MISMATCH: stateRefusal('delete')
  },
  fields: [confirmField('this data asset')],
  resolve: ({ data }) => ({
    heading: wordsFor(data.attributes.titleName),
    fields: [confirmField(data.attributes.titleName)]
  }),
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
  goesTo: ({ answers }) => (answers.confirm === yes ? deletedAddress : null)
})
