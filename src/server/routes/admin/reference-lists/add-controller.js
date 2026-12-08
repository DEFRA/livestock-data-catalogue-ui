import { statusCodes } from '#/server/common/constants/status-codes.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { dropReferenceList } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { referenceValueDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { checkForm, formField } from '../admin-form.js'
import { rememberMessage } from '../admin-message.js'
import { redirectTo } from '../admin-pages.js'
import { adminOptions } from '../admin-route.js'
import { listAddress, referenceListPages } from './reference-list-catalogue.js'
import { buildFormPage } from './reference-list-view.js'
import { createDocument } from './reference-value-documents.js'
import {
  apiFieldsFor,
  fieldsFor,
  referenceValueRules
} from './reference-value-fields.js'

/**
 * The page to add a value to a reference list (UI-PAGES.md section 6.5), for
 * each of the 13 lists that take new values: the code, the name, a description
 * (not for licences) and the list's extra members. The 3 code lists have no
 * add page, so their addresses are "Page not found".
 */

function showForm(h, { page, values, formErrors }) {
  const title = `Add a value to ${page.name}`
  const view = h.view('admin/form', {
    pageTitle: title,
    heading: title,
    formAction: `${listAddress(page)}/add`,
    backHref: listAddress(page),
    submitText: 'Save value',
    ...buildFormPage({ page, values, formErrors })
  })
  return formErrors ? view.code(statusCodes.badRequest) : view
}

/**
 * Adds a value. A code typed in lower case is saved in capitals. The answers
 * are checked, then the API checks them again: a problem with an answer shows
 * the page again with the answers kept, and anything else is the problem page.
 * After the value is added the list is dropped from this instance's cache, so
 * the value shows at once (UD11).
 */
function saveHandler(page) {
  const fieldIds = fieldsFor(page).map(({ id }) => id)
  const rules = referenceValueRules(page)

  return async function addValue(request, h) {
    const { values, formErrors } = checkForm(rules, request.payload, fieldIds)
    if (formErrors) {
      return showForm(h, { page, values: request.payload, formErrors })
    }

    try {
      await request.catalogueApi.post(page.path, {
        body: createDocument(page, values),
        schema: referenceValueDocument
      })
    } catch (error) {
      const apiErrors = formErrorsFrom(error, apiFieldsFor(page))
      if (!apiErrors) {
        throw error
      }
      return showForm(h, {
        page,
        values: request.payload,
        formErrors: apiErrors
      })
    }

    dropReferenceList(page.key)
    rememberMessage(request, `Value added. Its code is ${values.code}`)
    return redirectTo(h, listAddress(page))
  }
}

function routesFor(page) {
  const path = `${listAddress(page)}/add`
  const form = Object.fromEntries(
    fieldsFor(page).map(({ id }) => [id, formField])
  )

  return [
    {
      method: 'GET',
      path,
      options: adminOptions(),
      handler: (_request, h) =>
        showForm(h, { page, values: {}, formErrors: null })
    },
    {
      method: 'POST',
      path,
      options: adminOptions({ form }),
      handler: saveHandler(page)
    }
  ]
}

/**
 * The GET and POST routes of the add page of every list that takes new values.
 */
export const addReferenceValueRoutes = referenceListPages
  .filter(({ canAdd }) => canAdd)
  .flatMap(routesFor)
