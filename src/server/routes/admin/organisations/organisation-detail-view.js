import { isHttpsAddress } from '#/server/common/helpers/format-values.js'
import { readOrganisation } from './organisation-documents.js'
import { organisationFields } from './organisation-fields.js'
import { parentName, typeName } from './organisation-list-view.js'
import {
  organisationAddress,
  organisationsAddress
} from './organisation-paths.js'

/**
 * One organisation's page (UI-PAGES.md section 6.2): a summary list with a
 * Change link for each answer.
 */

const notGiven = 'Not given'

/**
 * A website shows as a link only when it is `https` (UD19): an `http` address
 * is shown as text, and never made into a link.
 */
function websiteRow(address) {
  if (address === '') {
    return { kind: 'text', text: notGiven }
  }
  return isHttpsAddress(address)
    ? { kind: 'link', href: address, text: address }
    : { kind: 'text', text: address }
}

function textRow(text) {
  return { kind: 'text', text: text === '' ? notGiven : text }
}

function rowsFor(values, { typeNames, names }) {
  return {
    name: textRow(values.name),
    abbreviatedName: textRow(values.abbreviatedName),
    organisationType: textRow(typeName(values.organisationType, typeNames)),
    parentOrganisation: textRow(parentName(values.parentOrganisation, names)),
    websiteReference: websiteRow(values.websiteReference),
    description: textRow(values.description)
  }
}

/**
 * @param {object} options
 * @param {object} options.resource - the organisation, from the API
 * @param {{ typeNames: Map<string, string>, names: Map<string, string> }} options.lists
 * @param {string|null} options.message
 */
export function buildDetailView({ resource, lists, message }) {
  const values = readOrganisation(resource)
  const rows = rowsFor(values, lists)
  const address = organisationAddress(resource.id)

  return {
    pageTitle: values.name,
    name: values.name,
    message,
    backHref: organisationsAddress,
    rows: organisationFields.map(({ id, slug, summaryKey }) => ({
      key: summaryKey,
      value: rows[id],
      changeHref: `${address}/${slug}`
    }))
  }
}
