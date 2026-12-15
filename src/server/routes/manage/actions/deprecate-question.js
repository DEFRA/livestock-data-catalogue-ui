import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetActionDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { relatedId } from '#/server/common/helpers/catalogue-api/json-api.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import {
  chooseMessages,
  defineQuestion
} from '../questions/definitions/question-helpers.js'
import { noneValue } from '../questions/fields/choice-field.js'
import {
  createDataAssetSearch,
  searchQuery
} from '../related-resources/related-search.js'
import { stateRefusal } from './action-refusals.js'
import { outcomeKinds, rememberOutcome } from './outcome-state.js'

const replacementMember = 'replacement'
const selectMessage =
  'Select the data asset that replaces it, or select that none does'
const fullMessage =
  'This data asset has too many related resources to name a replacement. Select that none does, or remove a related resource first'
const replaceable = new Set([
  publicationStates.published,
  publicationStates.deprecated
])

function canReplace(dataAsset) {
  return replaceable.has(relatedId(dataAsset, 'publicationState'))
}

export const deprecateQuestion = defineQuestion({
  path: 'deprecate',
  heading: 'Deprecate',
  hasOwnHeading: true,
  hasNoSavingNotice: true,
  hasSavedAnswers: false,
  requiredPermission: 'canDeprecate',
  submitText: 'Deprecate data asset',
  savedAction: 'data-asset-deprecated',
  intro: {
    warning:
      'Catalogue users will still see this data asset, with a label saying it is being replaced.',
    paragraphs: [
      'Deprecating a data asset does not change its lifecycle state.'
    ],
    link: { text: 'Change its lifecycle state', path: 'status/lifecycle' }
  },
  search: {
    fieldId: replacementMember,
    query: searchQuery,
    load: createDataAssetSearch({
      label: 'Search for the data asset that replaces it',
      canChoose: canReplace
    })
  },
  searchAlternative: {
    fieldId: replacementMember,
    value: noneValue,
    buttonText: 'Deprecate without a replacement'
  },
  pageMessages: { LIST_FULL: { text: fullMessage } },
  refusals: {
    INVALID_STATE_CHANGE: stateRefusal('deprecate'),
    REVISION_MISMATCH: stateRefusal('deprecate')
  },
  fields: [
    {
      type: 'radios',
      member: replacementMember,
      label: 'Which data asset replaces it?',
      list: 'dataAssets',
      isFoundBySearch: true,
      noneText: 'No data asset replaces it',
      messages: {
        ...chooseMessages(selectMessage),
        UNKNOWN_DATA_ASSET: selectMessage,
        INVALID_REPLACEMENT: selectMessage
      }
    }
  ],
  resolve: ({ data }) => ({
    heading: `Deprecate ${data.attributes.titleName}`
  }),
  save: (identifier) => ({
    method: 'post',
    path: dataAssetPath(identifier, 'deprecations'),
    type: 'deprecations',
    schema: dataAssetActionDocument
  }),
  afterSaved({ request, context, answers }) {
    const chosen = context.choices[replacementMember]?.find(
      ({ value }) => value === answers[replacementMember]
    )
    rememberOutcome(request, {
      kind: outcomeKinds.deprecated,
      identifier: context.identifier,
      replacement: chosen?.text ?? null
    })
  },
  goesTo: ({ links }) => links('deprecated')
})
