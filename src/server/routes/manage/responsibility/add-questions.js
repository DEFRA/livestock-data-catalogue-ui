import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { governanceChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import {
  chooseMessages,
  dateMessages,
  defineQuestion
} from '../questions/definitions/question-helpers.js'
import {
  organisationsList,
  peopleList
} from '../questions/fields/choice-field.js'
import {
  assignmentsFull,
  assignmentsMember,
  chosenName,
  custodianRole,
  custodiansFull,
  custodiansMember,
  dateHint,
  notListed,
  roleCodes,
  roles,
  section
} from './responsibility-words.js'

function addedPage(page) {
  return defineQuestion({
    section,
    isAdministratorOnly: true,
    hasSavedAnswers: false,
    ...page
  })
}

function assignmentPage(roleCode, slug) {
  const role = roles[roleCode]
  const selectPerson = `Select the ${role.name}`
  const dateName = `the date they became the ${role.name}`
  const ownerRefusals =
    roleCode === roleCodes.owner
      ? {
          DATA_OWNER_OVERLAP: {
            text: "End the current data owner's assignment before you add a new data owner"
          }
        }
      : {}

  return addedPage({
    path: `${section}/${slug}/add`,
    heading: `Add a ${role.name}`,
    submitText: `Add ${role.name}`,
    savedAction: `${slug}-added`,
    beforeFields: { paragraphs: [notListed], hasRegisterPersonLink: true },
    fields: [
      {
        type: 'radios',
        member: 'person',
        changes: assignmentsMember,
        list: peopleList,
        label: `Who is the ${role.name}?`,
        messages: {
          ...chooseMessages(selectPerson),
          CHOOSE_REGISTERED_PERSON: selectPerson,
          ROLE_MUST_BE_PERSON: selectPerson
        }
      },
      {
        type: 'date',
        member: 'effectiveFromDate',
        changes: assignmentsMember,
        label: `When did they become the ${role.name}?`,
        dateName,
        hint: dateHint,
        messages: dateMessages(dateName, true)
      }
    ],
    pageMessages: {
      ...ownerRefusals,
      ASSIGNMENT_OVERLAP: {
        text: ({ answers, choices }) =>
          `${chosenName(choices, 'person', answers)} is already a ${role.name} on these dates`
      },
      LIST_FULL: { text: assignmentsFull }
    },
    save: (identifier) => ({
      method: 'post',
      path: dataAssetPath(identifier, 'governance-assignments'),
      type: 'dataAssetGovernanceAssignments',
      relationships: {
        governanceRole: {
          data: { type: 'dataAssetGovernanceRoles', id: roleCode }
        }
      },
      schema: governanceChangedDocument
    })
  })
}

const selectOrganisation = 'Select the organisation'
const custodianDateName = 'the date it became a data custodian'

const custodianPage = addedPage({
  path: `${section}/data-custodian/add`,
  heading: `Add a ${custodianRole.name}`,
  submitText: `Add ${custodianRole.name}`,
  savedAction: 'data-custodian-added',
  fields: [
    {
      type: 'radios',
      member: 'organisation',
      changes: custodiansMember,
      list: organisationsList,
      label: 'Which organisation is a data custodian?',
      messages: {
        ...chooseMessages(selectOrganisation),
        UNKNOWN_ORGANISATION: selectOrganisation,
        CUSTODIAN_MUST_BE_ORGANISATION: selectOrganisation
      }
    },
    {
      type: 'date',
      member: 'effectiveFromDate',
      changes: custodiansMember,
      label: 'When did it become a data custodian?',
      dateName: custodianDateName,
      hint: dateHint,
      messages: dateMessages(custodianDateName, true)
    }
  ],
  pageMessages: {
    CUSTODIAN_ALREADY_FROM_DATE: {
      text: 'This organisation is already a data custodian from that date'
    },
    LIST_FULL: { text: custodiansFull }
  },
  save: (identifier) => ({
    method: 'post',
    path: dataAssetPath(identifier, 'custodians'),
    type: 'dataAssetCustodians',
    schema: governanceChangedDocument
  })
})

export const addQuestions = [
  assignmentPage(roleCodes.owner, 'data-owner'),
  assignmentPage(roleCodes.steward, 'data-steward'),
  custodianPage
]
