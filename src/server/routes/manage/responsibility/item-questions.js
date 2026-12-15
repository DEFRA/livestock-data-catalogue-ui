import { governanceChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { formatCalendarDate } from '#/server/common/helpers/format-values.js'
import { todayInLondon } from '#/server/common/helpers/london-date.js'
import {
  dateMessages,
  defineQuestion
} from '../questions/definitions/question-helpers.js'
import { yes } from '../questions/fields/yes-no-field.js'
import {
  assignmentsInclude,
  custodiansInclude,
  openAssignment,
  openCustodian
} from './responsibility-items.js'
import {
  assignmentsMember,
  custodiansMember,
  dateHint,
  deprecatedRefusals,
  itemApiPath,
  section
} from './responsibility-words.js'

const endDateName = 'the end date'
const withdrawHint =
  'Only withdraw an assignment that was added by mistake – it will be listed as withdrawn'

const kinds = {
  assignment: {
    generic: 'assignment',
    logName: 'assignment',
    parameter: 'assignmentId',
    segment: 'assignments',
    collection: 'governance-assignments',
    type: 'dataAssetGovernanceAssignments',
    changes: assignmentsMember,
    include: assignmentsInclude,
    open: openAssignment,
    refusals: deprecatedRefusals
  },
  custodian: {
    generic: 'data custodian',
    logName: 'custodian',
    parameter: 'custodianId',
    segment: 'custodians',
    collection: 'custodians',
    type: 'dataAssetCustodians',
    changes: custodiansMember,
    include: custodiansInclude,
    open: openCustodian,
    refusals: () => ({})
  }
}

function saveOf(kind, id) {
  return (identifier) => ({
    method: 'patch',
    path: itemApiPath(identifier, kind.collection, id),
    type: kind.type,
    id,
    schema: governanceChangedDocument
  })
}

function endDateField(kind, { heading, startDate }) {
  const started = formatCalendarDate(startDate) ?? 'the date it started'

  return {
    type: 'date',
    member: 'effectiveToDate',
    changes: kind.changes,
    question: heading,
    dateName: endDateName,
    hint: dateHint,
    messages: {
      ...dateMessages(endDateName, true),
      DATE_ORDER: `The end date must be the same as or after ${started}`
    }
  }
}

function endQuestion(kind) {
  const generic = { heading: `When does this ${kind.generic} stop?` }

  return defineQuestion({
    path: `${section}/${kind.segment}/{${kind.parameter}}/end`,
    section,
    isAdministratorOnly: true,
    hasSavedAnswers: false,
    include: kind.include,
    heading: generic.heading,
    submitText: `End ${kind.generic}`,
    savedAction: `${kind.logName}-ended`,
    fields: [endDateField(kind, generic)],
    resolve(details) {
      const { role, name, startDate } = kind.open(details, todayInLondon())
      const id = details.params[kind.parameter]
      const heading = `When does ${name} stop being a ${role.name}?`

      return {
        path: `${section}/${kind.segment}/${id}/end`,
        heading,
        submitText: `End ${role.name}`,
        fields: [endDateField(kind, { heading, startDate })],
        pageMessages: kind.refusals(name),
        save: saveOf(kind, id)
      }
    }
  })
}

function withdrawQuestion(kind) {
  const generic = {
    heading: `Are you sure you want to withdraw this ${kind.generic}?`
  }
  const withdrawField = (heading, message) => ({
    type: 'yesNo',
    member: 'withdrawnFlag',
    changes: kind.changes,
    question: heading,
    hasUserText: true,
    hint: withdrawHint,
    messages: { REQUIRED: message }
  })

  return defineQuestion({
    path: `${section}/${kind.segment}/{${kind.parameter}}/withdraw`,
    section,
    isAdministratorOnly: true,
    hasSavedAnswers: false,
    include: kind.include,
    heading: generic.heading,
    submitText: `Withdraw ${kind.generic}`,
    savedAction: `${kind.logName}-withdrawn`,
    fields: [
      withdrawField(generic.heading, 'Select yes if you want to withdraw')
    ],
    isSaveNeeded: ({ withdrawnFlag }) => withdrawnFlag === yes,
    resolve(details) {
      const { role, name } = kind.open(details, todayInLondon())
      const id = details.params[kind.parameter]
      const heading = `Are you sure you want to withdraw ${name} as a ${role.name}?`

      return {
        path: `${section}/${kind.segment}/${id}/withdraw`,
        heading,
        submitText: `Withdraw ${role.name}`,
        fields: [
          withdrawField(heading, `Select yes if you want to withdraw ${name}`)
        ],
        pageMessages: kind.refusals(name),
        save: saveOf(kind, id)
      }
    }
  })
}

export const itemQuestions = [
  endQuestion(kinds.assignment),
  endQuestion(kinds.custodian),
  withdrawQuestion(kinds.assignment),
  withdrawQuestion(kinds.custodian)
]
