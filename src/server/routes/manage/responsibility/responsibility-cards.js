import { formatCalendarDate } from '#/server/common/helpers/format-values.js'
import { isOpenOn } from '#/server/common/helpers/london-date.js'
import { kinds } from './responsibility-records.js'
import { roleCodes } from './responsibility-words.js'

const noneAdded = 'None added'
const idParameter = {
  [kinds.assignment]: 'assignmentId',
  [kinds.custodian]: 'custodianId'
}
const endAddress = {
  [kinds.assignment]: 'responsibility/assignments/{assignmentId}/end',
  [kinds.custodian]: 'responsibility/custodians/{custodianId}/end'
}
const withdrawAddress = {
  [kinds.assignment]: 'responsibility/assignments/{assignmentId}/withdraw',
  [kinds.custodian]: 'responsibility/custodians/{custodianId}/withdraw'
}

function periodOf({ effectiveFromDate, effectiveToDate }) {
  const from = formatCalendarDate(effectiveFromDate)
  const to = formatCalendarDate(effectiveToDate)
  const start = from ? `From ${from}` : 'Start date not available'

  return to ? `${start} to ${to}` : start
}

function hiddenTextOf(record) {
  return `${record.name} as ${record.role.name}`
}

function actionsOf(record, links, wanted = ['End', 'Withdraw']) {
  const params = { [idParameter[record.kind]]: record.id }

  return [
    ['End', links(endAddress[record.kind], params)],
    ['Withdraw', links(withdrawAddress[record.kind], params)]
  ]
    .filter(([text, href]) => wanted.includes(text) && href !== null)
    .map(([text, href]) => ({
      text,
      href,
      visuallyHiddenText: hiddenTextOf(record)
    }))
}

function rowOf(record, links, canAssign) {
  return {
    name: record.name,
    contact: record.contact,
    period: periodOf(record.attributes),
    actions: canAssign ? actionsOf(record, links) : []
  }
}

function cardActions(candidates, canAssign) {
  return canAssign
    ? candidates
        .filter(([, href]) => href !== null)
        .map(([text, href]) => ({ text, href }))
    : []
}

function cardOf({ title, records, candidates, links, canAssign }) {
  return {
    title,
    empty: noneAdded,
    rows: records.map((record) => rowOf(record, links, canAssign)),
    actions: cardActions(candidates, canAssign)
  }
}

export function cardsOf({ current, hasOwnerToChange, links, canAssign }) {
  const common = { links, canAssign }
  const recordsIn = (roleCode) =>
    current.filter((record) => record.roleCode === roleCode)
  const ownerAction = hasOwnerToChange
    ? ['Change the data owner', links('responsibility/change-data-owner')]
    : ['Add a data owner', links('responsibility/data-owner/add')]

  return [
    cardOf({
      ...common,
      title: 'Data owner',
      records: recordsIn(roleCodes.owner),
      candidates: [ownerAction]
    }),
    cardOf({
      ...common,
      title: 'Data stewards',
      records: recordsIn(roleCodes.steward),
      candidates: [
        ['Add a data steward', links('responsibility/data-steward/add')]
      ]
    }),
    cardOf({
      ...common,
      title: 'Data custodians',
      records: recordsIn(roleCodes.custodian),
      candidates: [
        ['Add a data custodian', links('responsibility/data-custodian/add')]
      ]
    })
  ]
}

function startOf({ attributes }) {
  return typeof attributes.effectiveFromDate === 'string'
    ? attributes.effectiveFromDate
    : ''
}

export function previousRowsOf(others, { links, canAssign, today }) {
  const canWithdraw = (record) =>
    canAssign && isOpenOn(record.attributes, today)

  return others
    .toSorted((first, second) => startOf(first).localeCompare(startOf(second)))
    .map((record) => ({
      who: record.name,
      role: record.role.heading,
      when:
        record.attributes.withdrawnFlag === true
          ? 'Withdrawn'
          : periodOf(record.attributes),
      actions: canWithdraw(record) ? actionsOf(record, links, ['Withdraw']) : []
    }))
}
