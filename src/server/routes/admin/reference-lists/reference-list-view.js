import { isHttpsAddress } from '#/server/common/helpers/format-values.js'
import {
  formPageOf,
  textFieldView
} from '#/server/common/helpers/forms/field-view.js'
import {
  listAddress,
  referenceListsAddress
} from './reference-list-catalogue.js'
import { fieldsFor } from './reference-value-fields.js'

/**
 * What the reference list pages show (UI-PAGES.md section 6.5): the 16 lists,
 * one list's values, and the form to add a value.
 */

const codeListsNote =
  "This list is set in the service's code. Ask the development team to change it."

function isGiven(value) {
  return typeof value === 'string' && value !== ''
}

/**
 * An address shows as a link only when it is `https` (UD19): an `http`
 * address is shown as text, and never made into a link.
 */
function addressRow(address) {
  return isHttpsAddress(address)
    ? { kind: 'link', href: address, text: address }
    : { kind: 'text', text: address }
}

function memberRows(page, value) {
  return [
    { key: 'Code', value: { kind: 'text', text: value.id } },
    ...(isGiven(value.description)
      ? [
          {
            key: 'Description',
            value: { kind: 'text', text: value.description }
          }
        ]
      : []),
    ...page.extras
      .filter(({ id }) => isGiven(value[id]))
      .map(({ id, label, kind }) => ({
        key: label,
        value:
          kind === 'address'
            ? addressRow(value[id])
            : { kind: 'text', text: value[id] }
      }))
  ]
}

/**
 * The page of all 16 lists: each as a summary card, so it fits at 320 px.
 * @param {{ page: import('./reference-list-catalogue.js').ReferenceListPage, count: number }[]} lists
 */
export function buildOverviewView(lists) {
  return {
    pageTitle: 'Reference lists',
    lists: lists.map(({ page, count }) => ({
      href: listAddress(page),
      name: page.name,
      count,
      canAdd: page.canAdd ? 'Yes' : 'No'
    }))
  }
}

/**
 * One list's page: every value as a summary card.
 * @param {object} options
 * @param {import('./reference-list-catalogue.js').ReferenceListPage} options.page
 * @param {readonly object[]} options.values - the list, from the reference
 * data (each value's `id` is its code)
 * @param {string|null} options.message
 */
export function buildListView({ page, values, message }) {
  return {
    pageTitle: page.name,
    name: page.name,
    message,
    backHref: referenceListsAddress,
    addHref: page.canAdd ? `${listAddress(page)}/add` : null,
    codeListsNote: page.canAdd ? null : codeListsNote,
    values: values.map((value) => ({
      name: value.name,
      rows: memberRows(page, value)
    }))
  }
}

/**
 * The components of the add page, with the user's answers kept.
 * @param {object} options
 * @param {import('./reference-list-catalogue.js').ReferenceListPage} options.page
 * @param {Record<string, string>} options.values - the answers to show
 * @param {{ errorSummary: object[], fieldErrors: object }|null} options.formErrors
 */
export function buildFormPage({ page, values, formErrors }) {
  const context = {
    values,
    fieldErrors: formErrors?.fieldErrors ?? {},
    isPageHeading: false
  }

  return formPageOf(
    fieldsFor(page).map((field) => textFieldView(field, context)),
    formErrors
  )
}
