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

/**
 * The pages that add a related resource (UI-PAGES.md section 5.9, S16): the
 * first asks how it is related and whether it is in the catalogue, and keeps
 * the answers in the session, because nothing is saved yet. The second, for a
 * data asset, searches for it and chooses from what is found. The third, for a
 * resource outside the catalogue, asks for its web address. Each of those saves
 * the relationship with the revision check, and says what that did to a
 * published data asset (a relationship is not material, so catalogue users see
 * it at once).
 */

const relationshipTypeMessage = 'Select how it is related'
const maxAddressText = maxAddressLength.toLocaleString('en-GB')
const webAddressExample = 'https://www.example.com/reports'
const webAddressMessage = `Enter a web address in the correct format, like ${webAddressExample}`
const targetMember = 'targetResourceIdentifier'
const selectDataAsset = 'Select the data asset'

/** Every answer on these pages is about the data asset's related resources */
function ofRelationships(field) {
  return { ...field, changes: relationshipsMember }
}

/**
 * The first page: how it is related, and whether it is in this catalogue. It
 * saves nothing, so its button is "Continue", and it keeps the answers for the
 * page that does, which it leads to.
 */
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
  // The user who comes back from the next page finds their answers again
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

/**
 * The relationship the user is adding, which the page after the first sends
 * with the answers of its own: how it is related. A user who has not been
 * through the first page (their session ended, or they came to the page
 * directly) starts again there.
 */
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
      // A new record has no old answer to remove, so a blank description is
      // left out, which the API takes (and `null` it does not)
      leavesOutBlanks: true,
      schema: relationshipChangedDocument
    })
  }
}

/**
 * How it is related is no longer a way the catalogue has (a new release took it
 * away since the user chose it), so they choose again. Nothing on the form is
 * wrong, so it is a page (UI-PAGES.md section 5.18).
 */
function relationshipTypeGonePage({ identifier }) {
  return {
    heading: 'Choose how it is related again',
    paragraphs: ['The way you chose to relate it is no longer available.'],
    links: [{ text: 'Choose how it is related', href: addAddress(identifier) }]
  }
}

/** What the pages that save a relationship have in common */
function savedPage(page) {
  return defineQuestion({
    section,
    savedAction: 'related-resource-added',
    hasSavedAnswers: false,
    forget: forgetRelatedAnswers,
    // The back link goes to the page the user came from
    steps: { previous: () => ({ path: addPage }), next: () => null },
    refusals: { UNKNOWN_CODE: relationshipTypeGonePage },
    resolve: ({ request }) => relationshipOf(request),
    ...page,
    pageMessages: { ...addedMessages, ...page.pageMessages }
  })
}

/** How the relationship is described, which is optional */
const descriptionQuestion = ofRelationships({
  ...descriptionField({
    member: 'description',
    name: 'Description',
    hint: 'Say how they are related'
  }),
  label: 'Describe the relationship (optional)'
})

/**
 * The second page: a data asset in this catalogue, found by a search and chosen
 * from what it finds (UD14). The search is on the same address, with the words
 * in it, and the form that saves comes only with results.
 */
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

/**
 * The third page: a resource outside this catalogue, by its web address, which
 * must be `https` (BQ20).
 */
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
      // An address can be copied with a key, a token or a password in it, which
      // would then be saved and shown to everyone who can see the data asset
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
