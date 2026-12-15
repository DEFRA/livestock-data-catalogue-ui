import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { relationshipChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import {
  chooseMessages,
  defineQuestion,
  descriptionField
} from '../questions/definitions/question-helpers.js'
import {
  addressKinds,
  maxAddressLength
} from '../questions/fields/address-field.js'
import { yes } from '../questions/fields/yes-no-field.js'
import { searchDataAssets, searchQuery } from './related-search.js'
import {
  forgetRelatedAnswers,
  keepRelatedAnswers,
  keptRelatedAnswers
} from './related-state.js'
import {
  addAddress,
  addPage,
  addedMessages,
  dataAssetPage,
  relationshipsMember,
  section,
  webAddressPage
} from './related-words.js'

const relationshipTypeMessage = 'Select how it is related'
const maxAddressText = maxAddressLength.toLocaleString('en-GB')
const webAddressExample = 'https://www.example.com/reports'
const webAddressMessage = `Enter a web address in the correct format, like ${webAddressExample}`
const targetMember = 'targetResourceIdentifier'
const selectDataAsset = 'Select the data asset'

function ofRelationships(field) {
  return { ...field, changes: relationshipsMember }
}

export const addQuestion = defineQuestion({
  path: addPage,
  section,
  heading: 'Add a related resource',
  submitText: 'Continue',
  hasSavedAnswers: false,
  isSaveNeeded: () => false,
  keep: keepRelatedAnswers,
  steps: {
    previous: () => null,
    next: ({ answers }) => ({
      path: answers.isInCatalogue === yes ? dataAssetPage : webAddressPage
    })
  },
  resolve: ({ request }) => ({
    keptAnswers: keptRelatedAnswers(request) ?? {}
  }),
  fields: [
    {
      type: 'radios',
      member: 'relationshipType',
      label: 'How is it related?',
      list: 'relationshipTypes',
      messages: chooseMessages(relationshipTypeMessage)
    },
    {
      type: 'yesNo',
      member: 'isInCatalogue',
      label: 'Is it in this catalogue?',
      messages: {
        REQUIRED: 'Select yes if the related resource is in this catalogue'
      }
    }
  ].map(ofRelationships)
})

function relationshipOf(request) {
  const kept = keptRelatedAnswers(request)
  if (kept === null) {
    return { startAgainAt: addPage }
  }

  return {
    save: (identifier) => ({
      method: 'post',
      path: dataAssetPath(identifier, 'data-asset-relationships'),
      type: 'dataAssetRelationships',
      relationships: {
        relationshipType: {
          data: { type: 'relationshipTypes', id: kept.relationshipType }
        }
      },
      leavesOutBlanks: true,
      schema: relationshipChangedDocument
    })
  }
}

function relationshipTypeGonePage({ identifier }) {
  return {
    heading: 'Choose how it is related again',
    paragraphs: ['The way you chose to relate it is no longer available.'],
    links: [{ text: 'Choose how it is related', href: addAddress(identifier) }]
  }
}

function savedPage(page) {
  return defineQuestion({
    section,
    savedAction: 'related-resource-added',
    hasSavedAnswers: false,
    forget: forgetRelatedAnswers,
    steps: { previous: () => ({ path: addPage }), next: () => null },
    refusals: { UNKNOWN_CODE: relationshipTypeGonePage },
    resolve: ({ request }) => relationshipOf(request),
    ...page,
    pageMessages: { ...addedMessages, ...page.pageMessages }
  })
}

const descriptionQuestion = ofRelationships({
  ...descriptionField({
    member: 'description',
    name: 'Description',
    hint: 'Say how they are related'
  }),
  label: 'Describe the relationship (optional)'
})

export const dataAssetQuestion = savedPage({
  path: dataAssetPage,
  heading: 'Which data asset is it?',
  submitText: 'Add related resource',
  search: {
    fieldId: targetMember,
    query: searchQuery,
    load: searchDataAssets
  },
  pageMessages: {
    UNKNOWN_DATA_ASSET: { text: selectDataAsset },
    RELATED_TO_ITSELF: { text: 'A data asset cannot be related to itself' }
  },
  fields: [
    ofRelationships({
      type: 'searched',
      member: targetMember,
      label: 'Which of these is it?',
      messages: { REQUIRED: selectDataAsset }
    }),
    descriptionQuestion
  ]
})

export const webAddressQuestion = savedPage({
  path: webAddressPage,
  heading: 'What is its web address?',
  submitText: 'Add related resource',
  pageMessages: { INVALID_RELATIONSHIP_TARGET: { text: webAddressMessage } },
  fields: [
    ofRelationships({
      type: 'address',
      addressKind: addressKinds.https,
      member: targetMember,
      label: 'Web address',
      classes: 'govuk-!-width-full',
      hint: `For example, ${webAddressExample} – do not include keys, tokens or passwords in the address`,
      hasSpellcheck: false,
      messages: {
        REQUIRED: 'Enter the web address',
        INVALID_URI: webAddressMessage,
        TOO_LONG: `Web address must be ${maxAddressText} characters or fewer`
      }
    }),
    descriptionQuestion
  ]
})
