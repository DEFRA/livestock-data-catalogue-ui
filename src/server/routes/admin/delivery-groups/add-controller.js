import { dropRecordNames } from '#/server/common/helpers/catalogue-api/record-names.js'
import { deliveryGroupDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'
import { renderForm } from '../admin-form-page.js'
import { organisationsPath } from '#/server/common/helpers/forms/api-paths.js'
import {
  addRecord,
  loadNamedRecords
} from '#/server/common/helpers/forms/form-records.js'
import { finishSave } from '../admin-save.js'
import { adminOptions } from '../admin-route.js'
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
  return renderForm(
    h,
    {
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
    },
    formErrors
  )
}

export const addDeliveryGroupPageController = {
  method: 'GET',
  path: addAddress,
  options: adminOptions(),
  async handler(request, h) {
    const organisations = await loadNamedRecords(
      request.catalogueApi,
      organisationsPath
    )
    return showForm(h, { values: {}, formErrors: null, organisations })
  }
}

export const addDeliveryGroupController = {
  method: 'POST',
  path: addAddress,
  options: adminOptions({ form: formFields }),
  async handler(request, h) {
    const organisations = await loadNamedRecords(
      request.catalogueApi,
      organisationsPath
    )

    return addRecord({
      request,
      rules: deliveryGroupRules(organisations.map(({ id }) => id)),
      fieldIds: deliveryGroupFieldIds,
      path: deliveryGroupsPath,
      createBody: createDocument,
      schema: deliveryGroupDocument,
      apiFields: apiFieldsFor(deliveryGroupFieldIds),
      showForm: (formErrors) =>
        showForm(h, { values: request.payload, formErrors, organisations }),
      finish: (values, body) =>
        finishSave(request, h, {
          message: `Delivery group added. Its name is ${values.name}`,
          address: deliveryGroupsAddress,
          dropCache: () => dropRecordNames(deliveryGroupsPath),
          logged: {
            action: 'delivery-group-added',
            record: { type: 'deliveryGroups', id: body.data.id }
          }
        })
    })
  }
}
