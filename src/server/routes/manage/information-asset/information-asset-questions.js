import { informationAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { informationAssetsPath } from '#/server/common/helpers/forms/api-paths.js'
import {
  chooseMessages,
  defineQuestion,
  shortTextField,
  singleQuestion
} from '../questions/definitions/question-helpers.js'
import { informationAssetsList } from '../questions/fields/choice-field.js'
import {
  addInformationAssetAndLink,
  informationAssetAddedPage,
  informationAssetNotLinked
} from './information-asset-link.js'
import {
  addPage,
  choosePage,
  informationAssetMember,
  newInformationAssetValue,
  section
} from './information-asset-words.js'

/**
 * The question pages about the information asset that gives a data asset its
 * security classification and retention period (UI-PAGES.md section 5.8,
 * S25): choosing one, and adding one, which leads on from the choice. Both
 * change the data asset's `informationAsset`, which is material (UD15).
 */

const chooseMessage =
  'Select the information asset that governs this data asset'
const maxRetentionLength = 2000

/**
 * Choosing the information asset: one of those there are, or a new one, which
 * is added on its own page first (so this page saves nothing when it is
 * chosen).
 */
export const chooseQuestion = singleQuestion({
  path: choosePage,
  section,
  heading: 'Which information asset governs this data asset?',
  savedAction: 'information-asset-chosen',
  steps: {
    previous: () => null,
    next: ({ answers }) =>
      answers[informationAssetMember] === newInformationAssetValue
        ? { path: addPage }
        : null
  },
  isSaveNeeded: (answers) =>
    answers[informationAssetMember] !== newInformationAssetValue,
  // With no information asset to choose from, the only thing to do is add one.
  // The user is then at the first page of adding, so its back link goes to the
  // summary
  skipTo: ({ choices }) =>
    choices[informationAssetMember].length === 0
      ? { path: addPage, isAdding: true }
      : null,
  field: {
    type: 'radios',
    member: informationAssetMember,
    // Every information asset (UD24), with what choosing it gives as the hint
    list: informationAssetsList,
    hint: 'It gives the data asset its security classification and retention period',
    otherChoices: [
      { value: newInformationAssetValue, text: 'Add a new information asset' }
    ],
    messages: {
      ...chooseMessages(chooseMessage),
      UNKNOWN_INFORMATION_ASSET: chooseMessage
    }
  }
})

const classificationMessage = 'Select the security classification'

/** Every answer on the page changes the information asset the data asset has */
function ofInformationAsset(field) {
  return { ...field, changes: informationAssetMember }
}

/**
 * Adding an information asset, which is in a list of its own, then linking the
 * data asset to it, which is a change to the data asset (so it has the
 * revision): `addInformationAssetAndLink` does the second call. The first can't
 * be undone. If someone else changed the data asset meanwhile, the user is told
 * the information asset was added and is sent to choose it, not to add it
 * again.
 */
export const addQuestion = defineQuestion({
  path: addPage,
  section,
  heading: 'Add a new information asset',
  submitText: 'Add information asset',
  savedAction: 'information-asset-added',
  hasSavedAnswers: false,
  // The back link goes to the choice the user came from, or to the summary when
  // there was nothing to choose from (they are adding, with no choice before)
  steps: {
    previous: ({ isAdding }) => (isAdding ? null : { path: choosePage }),
    next: () => null
  },
  refusals: { [informationAssetNotLinked]: informationAssetAddedPage },
  fields: [
    shortTextField({
      member: 'name',
      name: 'Name',
      required: 'Enter a name',
      label: 'Name',
      classes: 'govuk-!-width-full',
      hint: 'For example, Livestock Traceability Records',
      messages: {
        NAME_IN_USE: 'An information asset with this name already exists'
      }
    }),
    {
      type: 'radios',
      member: 'securityClassification',
      label: 'Security classification',
      list: 'securityClassifications',
      messages: {
        ...chooseMessages(classificationMessage),
        UNKNOWN_CODE: classificationMessage
      }
    },
    shortTextField({
      member: 'retentionPeriodDescription',
      name: 'Retention period',
      required: 'Enter how long the data is kept',
      max: maxRetentionLength,
      label: 'How long is the data kept?',
      classes: 'govuk-!-width-full',
      hint: 'For example, 7 years after the last movement'
    })
  ].map(ofInformationAsset),
  save: (identifier) => ({
    method: 'post',
    path: informationAssetsPath,
    type: 'informationAssets',
    isOutsideDataAsset: true,
    schema: informationAssetDocument,
    afterSave: ({ client, revision, saved }) =>
      addInformationAssetAndLink({ client, identifier, revision, saved })
  })
})

/** Every question page about the information asset, in the order of the plan */
export const informationAssetQuestions = [chooseQuestion, addQuestion]
