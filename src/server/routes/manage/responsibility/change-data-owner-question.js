import { governanceChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { formatCalendarDate } from '#/server/common/helpers/format-values.js'
import { todayInLondon } from '#/server/common/helpers/london-date.js'
import {
  chooseMessages,
  dateMessages,
  defineQuestion
} from '../questions/definitions/question-helpers.js'
import { peopleList } from '../questions/fields/choice-field.js'
import { assignmentsInclude, currentOwner } from './responsibility-items.js'
import {
  assignmentsFull,
  assignmentsMember,
  chosenName,
  dateHint,
  notListed,
  ownerGapText,
  section
} from './responsibility-words.js'

/**
 * "Change the data owner" (UI-PAGES.md section 5.6, D39), for catalogue
 * administrators: when the current data owner stops, who the new one is and
 * when they start, in one step, so there is never a time with 2 owners or none.
 * The page is made for the current data owner, whose name it uses. It doesn't
 * exist without one.
 */

const stopMember = 'currentDataOwnerEffectiveToDate'
const personMember = 'newDataOwner'
const startMember = 'newDataOwnerEffectiveFromDate'
const selectOwner = 'Select the data owner'
const startDateName = 'the date the new data owner starts'
const unknownOwner = 'the current data owner'

function changeFields({ owner, startedOn }) {
  const stopDateName = `the date ${owner} stops being the data owner`
  const started = formatCalendarDate(startedOn) ?? 'the date they started'
  const startsAfterStop = `The date the new data owner starts must be after the date ${owner} stops`

  return [
    {
      type: 'date',
      member: stopMember,
      changes: assignmentsMember,
      label: `When does ${owner} stop being the data owner?`,
      dateName: stopDateName,
      hint: dateHint,
      messages: {
        ...dateMessages(stopDateName, true),
        DATE_ORDER: `The date ${owner} stops must be the same as or after ${started}`
      }
    },
    {
      type: 'radios',
      member: personMember,
      changes: assignmentsMember,
      list: peopleList,
      label: 'Who is the new data owner?',
      messages: {
        ...chooseMessages(selectOwner),
        CHOOSE_REGISTERED_PERSON: selectOwner,
        ROLE_MUST_BE_PERSON: selectOwner
      }
    },
    {
      type: 'date',
      member: startMember,
      changes: assignmentsMember,
      label: 'When do they become the data owner?',
      dateName: startDateName,
      hint: 'This is usually the day after the current data owner stops – for example, 27 3 2024',
      messages: {
        ...dateMessages(startDateName, true),
        DATE_ORDER: startsAfterStop
      }
    }
  ]
}

/** Words for the codes the API gives with no member at fault */
function pageMessagesFor(owner) {
  const startsAfterStop = `The date the new data owner starts must be after the date ${owner} stops`

  return {
    LIST_FULL: { text: assignmentsFull },
    DATA_OWNER_OVERLAP: { text: startsAfterStop, field: startMember },
    ASSIGNMENT_OVERLAP: {
      text: ({ answers, choices }) =>
        `${chosenName(choices, personMember, answers)} is already a data owner on these dates`,
      field: startMember
    },
    DEPRECATED_DATA_OWNER_GAP: { text: ownerGapText(owner), field: startMember }
  }
}

export const changeDataOwnerQuestion = defineQuestion({
  path: `${section}/change-data-owner`,
  section,
  heading: 'Change the data owner',
  isAdministratorOnly: true,
  hasSavedAnswers: false,
  include: assignmentsInclude,
  submitText: 'Change data owner',
  savedAction: 'data-owner-changed',
  beforeFields: { paragraphs: [notListed], hasRegisterPersonLink: true },
  fields: changeFields({ owner: unknownOwner }),
  pageMessages: pageMessagesFor(unknownOwner),
  save: (identifier) => ({
    method: 'post',
    path: dataAssetPath(identifier, 'data-owner-changes'),
    type: 'dataOwnerChanges',
    schema: governanceChangedDocument
  }),
  resolve(details) {
    const { name, startDate } = currentOwner(details, todayInLondon())

    return {
      fields: changeFields({ owner: name, startedOn: startDate }),
      pageMessages: pageMessagesFor(name)
    }
  }
})
