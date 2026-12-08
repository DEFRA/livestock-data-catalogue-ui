import { statusCodes } from '#/server/common/constants/status-codes.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { deliveryGroupDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { checkForm, formField } from '../admin-form.js'
import { adminOptions } from '../admin-route.js'
import { loadOrganisations, finishSave } from './delivery-group-api.js'
import { createDocument } from './delivery-group-documents.js'
import {
  apiFieldsFor,
  deliveryGroupFieldIds,
  deliveryGroupRules
} from './delivery-group-fields.js'
import { buildFormPage } from './delivery-group-form-view.js'
import {
  deliveryGroupsAddress,
  deliveryGroupsPath
} from './delivery-group-paths.js'

const addAddress = `${deliveryGroupsAddress}/add`
const addTitle = 'Add a delivery group'
const formFields = Object.fromEntries(
  deliveryGroupFieldIds.map((id) => [id, formField])
)

function showForm(h, { values, formErrors, organisations }) {
  const view = h.view('admin/form', {
    pageTitle: addTitle,
    heading: addTitle,
    formAction: addAddress,
    backHref: deliveryGroupsAddress,
    submitText: 'Save delivery group',
    ...buildFormPage({
      fieldIds: deliveryGroupFieldIds,
      values,
      formErrors,
      organisations,
      isPageHeading: false
    })
  })
  return formErrors ? view.code(statusCodes.badRequest) : view
}

/**
 * The page to add a delivery group (UI-PAGES.md section 6.3): every question
 * on one page. The organisation radios list every organisation (UD24).
 */
export const addDeliveryGroupPageController = {
  method: 'GET',
  path: addAddress,
  options: adminOptions(),
  async handler(request, h) {
    const organisations = await loadOrganisations(request.catalogueApi)
    return showForm(h, { values: {}, formErrors: null, organisations })
  }
}

/**
 * Adds a delivery group. The answers are checked against what the page
 * offered, then the API checks them again; a problem with an answer shows the
 * page again with the answers kept, and anything else is the problem page.
 */
export const addDeliveryGroupController = {
  method: 'POST',
  path: addAddress,
  options: adminOptions({ form: formFields }),
  async handler(request, h) {
    const client = request.catalogueApi
    const organisations = await loadOrganisations(client)
    const { values, formErrors } = checkForm(
      deliveryGroupRules(organisations.map(({ id }) => id)),
      request.payload,
      deliveryGroupFieldIds
    )
    if (formErrors) {
      return showForm(h, { values: request.payload, formErrors, organisations })
    }

    try {
      await client.post(deliveryGroupsPath, {
        body: createDocument(values),
        schema: deliveryGroupDocument
      })
    } catch (error) {
      const apiErrors = formErrorsFrom(
        error,
        apiFieldsFor(deliveryGroupFieldIds)
      )
      if (!apiErrors) {
        throw error
      }
      return showForm(h, {
        values: request.payload,
        formErrors: apiErrors,
        organisations
      })
    }

    return finishSave(request, h, {
      message: `Delivery group added. Its name is ${values.name}`,
      address: deliveryGroupsAddress
    })
  }
}
