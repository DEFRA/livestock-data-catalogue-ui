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

const codeListsNote =
  "This list is set in the service's code. Ask the development team to change it."

function isGiven(value) {
  return typeof value === 'string' && value !== ''
}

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
