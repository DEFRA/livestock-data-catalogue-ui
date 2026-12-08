import { formatCalendarDate } from '#/server/common/helpers/format-values.js'
import { isOpenOn } from '#/server/common/helpers/london-date.js'
import { kinds } from './responsibility-records.js'
import { roleCodes } from './responsibility-words.js'

/**
 * The cards of the responsibility summary (UI-PAGES.md section 5.6): a card
 * each for the data owner, the data stewards and the data custodians, a row for
 * each who is responsible now, with "End" and "Withdraw" on it, and "Add"
 * (or "Change the data owner") on the card, for a user who can assign roles. A
 * link to a page that is not built is left out (see manage-pages.js). The
 * assignments that ended, haven't started or were withdrawn are in a table.
 */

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

/** "From 1 January 2026", and "to 31 March 2027" when it has an end */
function periodOf({ effectiveFromDate, effectiveToDate }) {
  const from = formatCalendarDate(effectiveFromDate)
  const to = formatCalendarDate(effectiveToDate)
  const start = from ? `From ${from}` : 'Start date not available'

  return to ? `${start} to ${to}` : start
}

/**
 * What the End and Withdraw links name, so each is unique (WCAG 2.4.4): the
 * person or organisation and the role, so someone who is a data owner and a data
 * steward has a link for each.
 */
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

/** The actions of a card that add or change someone, for pages that are built */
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

/**
 * @param {object} options
 * @param {import('./responsibility-records.js').Responsible[]} options.current
 * - who is responsible now
 * @param {boolean} options.hasOwnerToChange - whether there is a data owner
 * that "Change the data owner" can end
 * @param {(path: string, params?: object) => string|null} options.links - from
 * `linksFor`
 * @param {boolean} options.canAssign - whether the user can assign roles
 * @returns {object[]} the cards: the data owner, the data stewards and the
 * data custodians
 */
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

/** When it started, as a calendar date that sorts as text; none sorts first */
function startOf({ attributes }) {
  return typeof attributes.effectiveFromDate === 'string'
    ? attributes.effectiveFromDate
    : ''
}

/**
 * The rows of the table of assignments that ended, haven't started or were
 * withdrawn (CAT-NFR-026: nothing is ever lost), the earliest first. A
 * withdrawn one says "Withdrawn" in When. One that hasn't started and wasn't
 * withdrawn can be withdrawn by a user who can assign roles, in case it was
 * added by mistake (BQ13); one that ended can't, by design, because it held
 * for a time.
 * @param {import('./responsibility-records.js').Responsible[]} others
 * @param {object} options
 * @param {(path: string, params?: object) => string|null} options.links - from
 * `linksFor`
 * @param {boolean} options.canAssign - whether the user can assign roles
 * @param {string} options.today - the date in London
 * @returns {{ who: string, role: string, when: string, actions: object[] }[]}
 */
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
      // Not current and still open means it hasn't started
      actions: canWithdraw(record) ? actionsOf(record, links, ['Withdraw']) : []
    }))
}
