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

/**
 * Deprecating a data asset (UI-PAGES.md section 5.14, journeys 2 and 3 criterion
 * 20): it stays in the catalogue with a label saying it is being replaced, by the
 * data asset the user finds with a search (the same search and states as the
 * related resources, interim decision 4), or by none. The lifecycle state isn't
 * changed. It ends on its outcome page.
 *
 * The replacement is a relationship, so its radios are the plain kind. Their
 * choices are what the page's search found (`isFoundBySearch`), and "No data
 * asset replaces it" is the "or" choice. When there is nothing to choose from,
 * a button of its own deprecates with no replacement, because a single radio
 * can't be a choice.
 */

const replacementMember = 'replacement'
const selectMessage =
  'Select the data asset that replaces it, or select that none does'
const fullMessage =
  'This data asset has too many related resources to name a replacement. Select that none does, or remove a related resource first'
const replaceable = new Set([
  publicationStates.published,
  publicationStates.deprecated
])

/**
 * A data asset found by its identifier may replace this one only if it is
 * published or deprecated: the API's search finds only those, but asking for a
 * data asset by its identifier also gives a draft or retired one the user
 * manages (`INVALID_REPLACEMENT`).
 */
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
    // No saved answers to name, so a change someone else made is a page
    REVISION_MISMATCH: stateRefusal('deprecate')
  },
  fields: [
    {
      type: 'radios',
      member: replacementMember,
      label: 'Which data asset replaces it?',
      // A data asset is the type of the link, and the choices are what the
      // search found, not a list to read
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
  // The panel says what replaces it, by the title the search showed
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
