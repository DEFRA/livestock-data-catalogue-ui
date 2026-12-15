import { dropReferenceList } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { referenceValueDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'
import { renderForm } from '../admin-form-page.js'
import { addRecord } from '#/server/common/helpers/forms/form-records.js'
import { finishSave } from '../admin-save.js'
import { adminOptions } from '../admin-route.js'
import { listAddress, referenceListPages } from './reference-list-catalogue.js'
import { buildFormPage } from './reference-list-view.js'
import { createDocument } from './reference-value-documents.js'
import {
  apiFieldsFor,
  fieldsFor,
  referenceValueRules
} from './reference-value-fields.js'

function showForm(h, { page, values, formErrors }) {
  const title = `Add a value to ${page.name}`

  return renderForm(
    h,
    {
      pageTitle: title,
      heading: title,
      formAction: `${listAddress(page)}/add`,
      backHref: listAddress(page),
      submitText: 'Save value',
      ...buildFormPage({ page, values, formErrors })
    },
    formErrors
  )
}

function saveHandler(page) {
  const fieldIds = fieldsFor(page).map(({ id }) => id)
  const rules = referenceValueRules(page)
  const apiFields = apiFieldsFor(page)

  return function addValue(request, h) {
    return addRecord({
      request,
      rules,
      fieldIds,
      path: page.path,
      createBody: (values) => createDocument(page, values),
      schema: referenceValueDocument,
      apiFields,
      showForm: (formErrors) =>
        showForm(h, { page, values: request.payload, formErrors }),
      finish: (values) =>
        finishSave(request, h, {
          message: `Value added. Its code is ${values.code}`,
          address: listAddress(page),
          dropCache: () => dropReferenceList(page.key),
          logged: {
            action: 'reference-value-added',
            record: { list: page.key, code: values.code }
          }
        })
    })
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

export const addReferenceValueRoutes = referenceListPages
  .filter(({ canAdd }) => canAdd)
  .flatMap(routesFor)
