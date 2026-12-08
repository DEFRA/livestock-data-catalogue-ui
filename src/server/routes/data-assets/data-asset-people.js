import {
  relatedId,
  relatedResource,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { isCurrentOn } from '#/server/common/helpers/london-date.js'
import { buildMailtoLink } from '#/server/common/helpers/mailto-link.js'
import { nameIn } from './data-asset-rows.js'

/**
 * The people on the data asset page (UI-PAGES.md section 4.3). Catalogue users
 * see the current Data Owner and Data Stewards with their name, organisation
 * and email address, and the creator and last reviewer by name only. The API
 * gives each person's `meta.directoryStatus`, and the page says so when
 * Microsoft Entra ID couldn't give a name.
 */

export const nameNotAvailable = 'Name not available'
export const noLongerInDirectory = 'No longer in Microsoft Entra ID'

const found = 'found'
const notFound = 'notFound'
const ownerRole = 'DATA_OWNER'
const stewardRole = 'DATA_STEWARD'
// Something before and after one @, with no spaces: enough to make a link
// that mail programs can read, which never needs more
const emailPattern = /^[^\s@]+@[^\s@]+$/

/**
 * The name of a person from the directory, or nothing when the directory
 * could not give it.
 * @param {object|null} person - an included `people` resource
 * @returns {string|null}
 */
export function nameFromDirectory(person) {
  const name = person?.attributes?.name
  return person?.meta?.directoryStatus === found &&
    typeof name === 'string' &&
    name.trim() !== ''
    ? name
    : null
}

/**
 * What the page shows for a person: their name, or why there is none.
 * @param {object} person - an included `people` resource
 * @returns {string}
 */
export function describePerson(person) {
  const name = nameFromDirectory(person)
  if (name !== null) {
    return name
  }
  return person.meta?.directoryStatus === notFound
    ? noLongerInDirectory
    : nameNotAvailable
}

/**
 * What the page shows of a person who is responsible: their name, organisation
 * and email address (a link), the email address only when the directory gave
 * the name too.
 * @param {object} person - an included `people` resource
 * @param {string|undefined} organisationName
 * @returns {{ name: string, organisationName?: string, emailAddress?: string, emailHref?: string }}
 */
export function describeContact(person, organisationName) {
  const email = person.attributes?.emailAddressReference
  const hasEmail =
    nameFromDirectory(person) !== null &&
    typeof email === 'string' &&
    emailPattern.test(email)

  return {
    name: describePerson(person),
    organisationName,
    ...(hasEmail
      ? { emailAddress: email, emailHref: buildMailtoLink(email) }
      : {})
  }
}

function currentPeopleInRole({ data, included, lists, today }, roleCode) {
  return relatedResources(data, 'governanceAssignments', included)
    .filter(
      (assignment) =>
        relatedId(assignment, 'governanceRole') === roleCode &&
        isCurrentOn(assignment.attributes ?? {}, today)
    )
    .map((assignment) => relatedResource(assignment, 'person', included))
    .filter((person) => person !== null)
    .map((person) =>
      describeContact(
        person,
        nameIn(lists.organisations, relatedId(person, 'organisation'))
      )
    )
}

/**
 * The people who are responsible now. A manager's answer also holds previous,
 * future and withdrawn responsibilities, so each one's dates are checked.
 * @returns {{ owners: object[], stewards: object[] }}
 */
export function currentOwnersAndStewards(context) {
  return {
    owners: currentPeopleInRole(context, ownerRole),
    stewards: currentPeopleInRole(context, stewardRole)
  }
}

/**
 * The names of the organisations that are data custodians now, which the API
 * includes with each custodian.
 * @returns {string[]}
 */
export function currentCustodianNames({ data, included, lists, today }) {
  return relatedResources(data, 'custodians', included)
    .filter((custodian) => isCurrentOn(custodian.attributes ?? {}, today))
    .map(
      (custodian) =>
        relatedResource(custodian, 'organisation', included)?.attributes
          ?.name ??
        nameIn(lists.organisations, relatedId(custodian, 'organisation'))
    )
    .filter((name) => typeof name === 'string')
}
