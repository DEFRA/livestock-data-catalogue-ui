import { dataAssetItemPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import {
  dataServiceDocument,
  removedFromDataAssetDocument
} from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { relatedId } from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataServicesPath } from '#/server/common/helpers/forms/api-paths.js'
import {
  chooseMessages,
  shortTextField
} from '../questions/definitions/question-helpers.js'
import {
  addressKinds,
  maxAddressLength
} from '../questions/fields/address-field.js'
import { dataServicesList } from '../questions/fields/choice-field.js'
import { yes } from '../questions/fields/yes-no-field.js'
import {
  addDataServiceAndLink,
  dataServiceAddedPage,
  dataServiceNotLinked
} from './data-service-link.js'
import { distributionPage } from './distribution-page.js'
import {
  distributionsMember,
  eventStreamCode,
  newDataServiceValue,
  section,
  summaryHref
} from './distribution-words.js'

/**
 * The pages that give a distribution its addresses, its data service, its
 * version and size, and that remove it (UI-PAGES.md section 5.7).
 */

const maxAddressText = maxAddressLength.toLocaleString('en-GB')
// An address can be copied with a key, a token or a password in it, which would
// then be saved and shown to everyone who can see the data asset
const addressHint = 'Do not include keys, tokens or passwords in the address'

/** An address, with the words for what it is and an example of one */
function addressQuestionField({ member, label, name, kind, example }) {
  return {
    type: 'address',
    addressKind: kind,
    member,
    label,
    hint: addressHint,
    hasSpellcheck: false,
    messages: {
      INVALID_URI: `Enter the ${name.toLowerCase()} in the correct format, like ${example}`,
      TOO_LONG: `${name} must be ${maxAddressText} characters or fewer`
    }
  }
}

const brokerMembers = new Set(['brokerReference', 'topicName'])
const addressFields = [
  addressQuestionField({
    member: 'accessReference',
    label: 'Access address (optional)',
    name: 'Access address',
    kind: addressKinds.web,
    example: 'https://api.example.com/movements'
  }),
  addressQuestionField({
    member: 'downloadReference',
    label: 'Download address (optional)',
    name: 'Download address',
    kind: addressKinds.web,
    example: 'https://www.example.com/movements.csv'
  }),
  addressQuestionField({
    member: 'brokerReference',
    label: 'Broker address (optional)',
    name: 'Broker address',
    kind: addressKinds.broker,
    example: 'amqps://broker.example.com'
  }),
  shortTextField({
    member: 'topicName',
    name: 'Topic',
    label: 'Topic (optional)',
    hasSpellcheck: false
  })
]

/**
 * Where people get a distribution. Only an event stream has a broker and a
 * topic (S18), and the API clears them when the type stops being one, so the
 * page asks for them only when the distribution is one now.
 */
export const addressesQuestion = distributionPage({
  slug: 'addresses',
  heading: 'Where can people get it?',
  fields: addressFields,
  resolveMore: ({ distribution }) => ({
    fields:
      relatedId(distribution, 'distributionType') === eventStreamCode
        ? addressFields
        : addressFields.filter(({ member }) => !brokerMembers.has(member))
  })
})

/**
 * Which data service delivers the distribution: one of the data services, none,
 * or a new one, which is added on its own page first (so this page saves
 * nothing when it is chosen).
 */
export const dataServiceQuestion = distributionPage({
  slug: 'data-service',
  heading: 'Which data service delivers it?',
  isSaveNeeded: ({ dataService }) => dataService !== newDataServiceValue,
  field: {
    type: 'radios',
    member: 'dataService',
    list: dataServicesList,
    noneText: 'None',
    otherChoices: [
      { value: newDataServiceValue, text: 'Add a new data service' }
    ],
    messages: {
      ...chooseMessages('Select the data service, or select None'),
      UNKNOWN_DATA_SERVICE: 'Select the data service, or select None'
    }
  }
})

const endpointExample = 'https://api.example.com/movements'

/**
 * Adding a data service, which is in a list of its own, then linking the
 * distribution to it, which is a change to the data asset (so it has the
 * revision): `addDataServiceAndLink` does the second call. The first can't be
 * undone. If someone else changed the data asset meanwhile, the user is told the
 * data service was added and is sent to choose it, not to add it again.
 */
export const addDataServiceQuestion = distributionPage({
  slug: 'add-data-service',
  heading: 'Add a new data service',
  submitText: 'Add data service',
  savedAction: 'data-service-added',
  hasSavedAnswers: false,
  fields: [
    shortTextField({
      member: 'titleName',
      name: 'Title',
      required: 'Enter a title',
      label: 'Title',
      classes: 'govuk-!-width-full',
      hint: 'For example, Livestock Movements API',
      messages: {
        TITLE_NAME_IN_USE: 'A data service with this title already exists'
      }
    }),
    {
      ...addressQuestionField({
        member: 'endpointReference',
        label: 'Endpoint address',
        name: 'Endpoint address',
        kind: addressKinds.web,
        example: endpointExample
      }),
      messages: {
        REQUIRED: 'Enter the endpoint address',
        INVALID_URI: `Enter the endpoint address in the correct format, like ${endpointExample}`,
        TOO_LONG: `Endpoint address must be ${maxAddressText} characters or fewer`
      }
    }
  ],
  resolveMore: ({ name, id }) => ({
    refusals: {
      [dataServiceNotLinked]: dataServiceAddedPage(name, id)
    },
    save: (identifier) => ({
      method: 'post',
      path: dataServicesPath,
      type: 'dataServices',
      isOutsideDataAsset: true,
      schema: dataServiceDocument,
      afterSave: ({ client, revision, saved }) =>
        addDataServiceAndLink({
          client,
          identifier,
          distributionId: id,
          revision,
          saved
        })
    })
  })
})

const maxVersionLength = 200

/** The version and the size, which are both optional */
export const versionAndSizeQuestion = distributionPage({
  slug: 'version-and-size',
  heading: 'Version and size (optional)',
  fields: [
    shortTextField({
      member: 'versionNumber',
      name: 'Version',
      label: 'Version (optional)',
      max: maxVersionLength,
      classes: 'govuk-input--width-10'
    }),
    {
      type: 'bytes',
      member: 'byteSizeQuantity',
      label: 'Size in bytes (optional)',
      classes: 'govuk-input--width-10',
      inputmode: 'numeric',
      suffix: 'bytes',
      messages: {
        NOT_A_WHOLE_NUMBER: 'Size must be a whole number of bytes',
        NEGATIVE_BYTE_SIZE: 'Size cannot be negative',
        TOO_BIG: 'Size must be 9,007,199,254,740,991 bytes or fewer'
      }
    }
  ]
})

/**
 * "You cannot remove [name]": the data asset is deprecated, which catalogue
 * users can still see, so it must keep at least 1 distribution (UQ13). It is a
 * page, because nothing on the form is wrong (UI-PAGES.md section 5.18).
 */
function cannotRemovePage(name) {
  return ({ identifier }) => ({
    heading: `You cannot remove ${name}`,
    paragraphs: [
      'Catalogue users can still see this data asset, so it must have at least 1 distribution.'
    ],
    links: [
      { text: 'Return to the distributions', href: summaryHref(identifier) }
    ]
  })
}

/** What removing says it will do to the page's words, for a distribution */
function removeWords(name) {
  const heading = `Are you sure you want to remove ${name}?`

  return {
    heading,
    fields: [removeField(heading, `Select yes if you want to remove ${name}`)]
  }
}

function removeField(question, message) {
  return {
    type: 'yesNo',
    member: 'confirm',
    changes: distributionsMember,
    question,
    // The question names the distribution, which can be one long word
    hasUserText: true,
    messages: { REQUIRED: message }
  }
}

const genericRemoval = removeWords('this distribution')

/**
 * Removing a distribution, after the user confirms it. "No" leaves everything as
 * it is. It is a change inside the data asset, which sends a published one back
 * to Draft, and the API answers with 200 and `meta.returnedToDraft`.
 */
export const removeQuestion = distributionPage({
  slug: 'remove',
  heading: genericRemoval.heading,
  fields: genericRemoval.fields,
  submitText: 'Remove distribution',
  savedAction: 'distribution-removed',
  hasSavedAnswers: false,
  steps: undefined,
  isSaveNeeded: ({ confirm }) => confirm === yes,
  resolveMore: ({ name, id }) => ({
    ...removeWords(name),
    refusals: { DEPRECATED_MUST_STAY_COMPLETE: cannotRemovePage(name) },
    save: (identifier) => ({
      method: 'delete',
      path: dataAssetItemPath(identifier, section, id),
      type: 'distributions',
      id,
      schema: removedFromDataAssetDocument
    })
  })
})
