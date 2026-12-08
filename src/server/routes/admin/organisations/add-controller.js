import { dropRecordNames } from '#/server/common/helpers/catalogue-api/record-names.js'
import { organisationDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'
import { renderForm } from '../admin-form-page.js'
import { addRecord } from '#/server/common/helpers/forms/form-records.js'
import { finishSave } from '../admin-save.js'
import { adminOptions } from '../admin-route.js'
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

const addAddress = `${organisationsAddress}/add`
const addTitle = 'Add an organisation'
const asksEverything = { types: true, parents: true }
const formFields = Object.fromEntries(
  organisationFieldIds.map((id) => [id, formField])
)

function showForm(h, { values, formErrors, choices }) {
  return renderForm(
    h,
    {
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
    },
    formErrors
  )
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
    const choices = await loadOrganisationChoices(
      request.catalogueApi,
      asksEverything
    )

    return addRecord({
      request,
      rules: organisationRules(allowListsOf(choices)),
      fieldIds: organisationFieldIds,
      path: organisationsPath,
      createBody: createDocument,
      schema: organisationDocument,
      apiFields: apiFieldsFor(organisationFieldIds),
      showForm: (formErrors) =>
        showForm(h, { values: request.payload, formErrors, choices }),
      finish: (values) =>
        finishSave(request, h, {
          message: `Organisation added. Its name is ${values.name}`,
          address: organisationsAddress,
          dropCache: () => dropRecordNames(organisationsPath)
        })
    })
  }
}
