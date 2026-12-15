import {
  relatedId,
  relatedResource,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { isCurrentOn } from '#/server/common/helpers/london-date.js'
import { buildMailtoLink } from '#/server/common/helpers/mailto-link.js'
import { nameIn } from './data-asset-rows.js'

export const nameNotAvailable = 'Name not available'
export const noLongerInDirectory = 'No longer in Microsoft Entra ID'

const found = 'found'
const notFound = 'notFound'
const ownerRole = 'DATA_OWNER'
const stewardRole = 'DATA_STEWARD'
const emailPattern = /^[^\s@]+@[^\s@]+$/

export function nameFromDirectory(person) {
  const name = person?.attributes?.name
  return person?.meta?.directoryStatus === found &&
    typeof name === 'string' &&
    name.trim() !== ''
    ? name
    : null
}

export function describePerson(person) {
  const name = nameFromDirectory(person)
  if (name !== null) {
    return name
  }
  return person.meta?.directoryStatus === notFound
    ? noLongerInDirectory
    : nameNotAvailable
}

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

export function currentOwnersAndStewards(context) {
  return {
    owners: currentPeopleInRole(context, ownerRole),
    stewards: currentPeopleInRole(context, stewardRole)
  }
}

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
