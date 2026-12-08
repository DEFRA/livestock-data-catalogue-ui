import { statusCodes } from '#/server/common/constants/status-codes.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { organisationDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { adminOptions } from '../admin-route.js'
import { checkForm, formField } from '../admin-form.js'
import {
  allowListsOf,
  loadOrganisationChoices
} from './organisation-choices.js'
import { createDocument } from './organisation-documents.js'
import {
  apiFieldsFor,
  organisationFieldIds,
  organisationRules
} from './organisation-fields.js'
import { buildFormPage } from './organisation-form-page.js'
import {
  organisationsAddress,
  organisationsPath
} from './organisation-paths.js'
import { finishSave } from './organisation-saved.js'

const addAddress = `${organisationsAddress}/add`
const addTitle = 'Add an organisation'
const asksEverything = { types: true, parents: true }
const formFields = Object.fromEntries(
  organisationFieldIds.map((id) => [id, formField])
)

function showForm(h, { values, formErrors, choices }) {
  const view = h.view('admin/organisations/form', {
    pageTitle: addTitle,
    heading: addTitle,
    formAction: addAddress,
    backHref: organisationsAddress,
    submitText: 'Save organisation',
    ...buildFormPage({
      fieldIds: organisationFieldIds,
      values,
      formErrors,
      choices,
      isPageHeading: false
    })
  })
  return formErrors ? view.code(statusCodes.badRequest) : view
}

/**
 * The page to add an organisation (UI-PAGES.md section 6.2): every question on
 * one page. The parent radios list every organisation (UD24).
 */
export const addOrganisationPageController = {
  method: 'GET',
  path: addAddress,
  options: adminOptions(),
  async handler(request, h) {
    const choices = await loadOrganisationChoices(
      request.catalogueApi,
      asksEverything
    )
    return showForm(h, { values: {}, formErrors: null, choices })
  }
}

async function createOrganisation(client, values) {
  return client.post(organisationsPath, {
    body: createDocument(values),
    schema: organisationDocument
  })
}

/**
 * Adds an organisation. The answers are checked against what the page offered,
 * then the API checks them again; a problem with an answer shows the page again
 * with the answers kept, and anything else is the problem page.
 */
export const addOrganisationController = {
  method: 'POST',
  path: addAddress,
  options: adminOptions({ form: formFields }),
  async handler(request, h) {
    const client = request.catalogueApi
    const choices = await loadOrganisationChoices(client, asksEverything)
    const { values, formErrors } = checkForm(
      organisationRules(allowListsOf(choices)),
      request.payload,
      organisationFieldIds
    )
    if (formErrors) {
      return showForm(h, { values: request.payload, formErrors, choices })
    }

    try {
      await createOrganisation(client, values)
    } catch (error) {
      const apiErrors = formErrorsFrom(
        error,
        apiFieldsFor(organisationFieldIds)
      )
      if (!apiErrors) {
        throw error
      }
      return showForm(h, {
        values: request.payload,
        formErrors: apiErrors,
        choices
      })
    }

    return finishSave(request, h, {
      message: `Organisation added. Its name is ${values.name}`,
      address: organisationsAddress
    })
  }
}
