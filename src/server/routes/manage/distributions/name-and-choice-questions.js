import {
  chooseMessages,
  defineQuestion,
  descriptionField,
  shortTextField
} from '../questions/definitions/question-helpers.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { distributionChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { distributionPage, ofDistribution } from './distribution-page.js'
import { addSteps } from './distribution-steps.js'
import {
  distributionsFull,
  section,
  summaryHref
} from './distribution-words.js'

const nameInUse = 'This data asset already has a distribution with this name'

const nameFields = [
  shortTextField({
    member: 'name',
    name: 'Name',
    required: 'Enter a name for the distribution',
    label: 'Name',
    classes: 'govuk-!-width-full',
    hint: 'For example, Movements API'
  }),
  {
    ...descriptionField({
      member: 'description',
      name: 'Description',
      hint: 'Say what it holds and how it differs from the others'
    }),
    label: 'Description (optional)'
  }
]

const nameMessages = {
  DISTRIBUTION_NAME_IN_USE: { text: nameInUse },
  LIST_FULL: { text: distributionsFull }
}

function cannotAddPage({ identifier, title }) {
  return {
    heading: `You cannot add a distribution to ${title}`,
    paragraphs: ['You cannot add a distribution to a deprecated data asset.'],
    links: [
      { text: 'Return to the distributions', href: summaryHref(identifier) }
    ]
  }
}

export const addDistributionQuestion = defineQuestion({
  path: `${section}/add`,
  section,
  heading: 'What is the distribution called?',
  submitText: 'Add distribution',
  savedAction: 'distribution-added',
  hasSavedAnswers: false,
  steps: addSteps,
  fields: nameFields.map(ofDistribution),
  pageMessages: nameMessages,
  refusals: { DEPRECATED_CANNOT_ADD_DISTRIBUTION: cannotAddPage },
  save: (identifier) => ({
    method: 'post',
    path: dataAssetPath(identifier, section),
    type: 'distributions',
    leavesOutBlanks: true,
    schema: distributionChangedDocument
  })
})

export const nameQuestion = distributionPage({
  slug: 'name',
  heading: 'What is the distribution called?',
  fields: nameFields,
  pageMessages: nameMessages
})

function choiceQuestion({ slug, heading, message, ...field }) {
  return distributionPage({
    slug,
    heading,
    field: {
      type: 'radios',
      ...field,
      messages: chooseMessages(message)
    }
  })
}

export const choiceQuestions = [
  choiceQuestion({
    slug: 'type',
    heading: 'What type of distribution is it?',
    member: 'distributionType',
    list: 'distributionTypes',
    message: 'Select the type of distribution'
  }),
  choiceQuestion({
    slug: 'access-method',
    heading: 'How is it accessed?',
    member: 'accessMethod',
    list: 'accessMethods',
    message: 'Select how it is accessed'
  }),
  choiceQuestion({
    slug: 'format',
    heading: 'What format is the data in?',
    member: 'distributionFormat',
    list: 'distributionFormats',
    message: 'Select the format'
  }),
  choiceQuestion({
    slug: 'authentication',
    heading: 'What authentication does it need?',
    member: 'authenticationMethod',
    list: 'authenticationMethods',
    dividedCode: 'NONE',
    message: 'Select the authentication it needs, or select None'
  }),
  choiceQuestion({
    slug: 'licence',
    heading: 'Which licence applies?',
    member: 'licence',
    list: 'licences',
    message: 'Select the licence'
  })
]
