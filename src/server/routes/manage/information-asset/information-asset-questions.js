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

const chooseMessage =
  'Select the information asset that governs this data asset'
const maxRetentionLength = 2000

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
  skipTo: ({ choices }) =>
    choices[informationAssetMember].length === 0
      ? { path: addPage, isAdding: true }
      : null,
  field: {
    type: 'radios',
    member: informationAssetMember,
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

function ofInformationAsset(field) {
  return { ...field, changes: informationAssetMember }
}

export const addQuestion = defineQuestion({
  path: addPage,
  section,
  heading: 'Add a new information asset',
  submitText: 'Add information asset',
  savedAction: 'information-asset-added',
  hasSavedAnswers: false,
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

export const informationAssetQuestions = [chooseQuestion, addQuestion]
