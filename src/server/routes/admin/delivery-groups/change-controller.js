import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import {
  recordPath,
  uuidSchema
} from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { deliveryGroupDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { checkForm, formField, revisionField } from '../admin-form.js'
import { adminOptions } from '../admin-route.js'
import { conflictErrors } from '../organisations/change-conflict.js'
import { finishSave, readDeliveryGroupToChange } from './delivery-group-api.js'
import {
  changeDocument,
  readDeliveryGroup
} from './delivery-group-documents.js'
import {
  apiFieldsFor,
  changeableFields,
  deliveryGroupRules
} from './delivery-group-fields.js'
import { buildFormPage } from './delivery-group-form-view.js'
import { deliveryGroupAddress } from './delivery-group-paths.js'

/**
 * One question page for each field of a delivery group that can change, the
 * name and the description (UI-PAGES.md section 6.3): the question is the
 * page's heading, the delivery group's name is the caption, and the revision
 * the user opened it at is kept in a hidden field and sent back as `If-Match`
 * (UD6).
 */

const submitText = 'Save delivery group'
const conflictTitle =
  'Someone else changed this delivery group after you opened this page'

function showForm(h, page) {
  const { field, deliveryGroupId, name, revision, values, formErrors } = page
  const view = h.view('admin/form', {
    pageTitle: field.question,
    caption: name,
    formAction: `${deliveryGroupAddress(deliveryGroupId)}/${field.slug}`,
    backHref: deliveryGroupAddress(deliveryGroupId),
    submitText,
    revision,
    ...buildFormPage({
      fieldIds: [field.id],
      values,
      formErrors,
      organisations: [],
      isPageHeading: true
    })
  })
  return formErrors ? view.code(statusCodes.badRequest) : view
}

function pageHandler(field) {
  return async function showChangePage(request, h) {
    const { deliveryGroupId } = request.params
    const { resource, revision } = await readDeliveryGroupToChange(
      request.catalogueApi,
      deliveryGroupId
    )
    const values = readDeliveryGroup(resource)

    return showForm(h, {
      field,
      deliveryGroupId,
      name: values.name,
      revision,
      values,
      formErrors: null
    })
  }
}

/**
 * What to show when the API refused the change: a field error, or someone
 * else's change (412) with what is saved now. Anything else is the problem
 * page, so the error is rethrown.
 */
async function refusedPage({ error, request, h, field, answer, page }) {
  const isConflict =
    error instanceof CatalogueApiError && error.kind === errorKinds.revision
  const isFieldError =
    error instanceof CatalogueApiError && error.kind === errorKinds.field
  if (!isConflict && !isFieldError) {
    throw error
  }

  const { resource, revision } = await readDeliveryGroupToChange(
    request.catalogueApi,
    page.deliveryGroupId
  )
  const saved = readDeliveryGroup(resource)
  const formErrors = isConflict
    ? conflictErrors({
        field,
        answer,
        saved: saved[field.id],
        title: conflictTitle
      })
    : formErrorsFrom(error, apiFieldsFor([field.id]))
  if (!formErrors) {
    throw error
  }

  return showForm(h, {
    ...page,
    name: saved.name,
    revision: isConflict ? revision : page.revision,
    formErrors
  })
}

function saveHandler(field) {
  return async function saveChange(request, h) {
    const client = request.catalogueApi
    const { deliveryGroupId } = request.params
    const answer = request.payload[field.id] ?? ''
    const page = {
      field,
      deliveryGroupId,
      name: '',
      revision: Number(request.payload.revision),
      values: { [field.id]: answer }
    }

    const { values, formErrors } = checkForm(
      { [field.id]: deliveryGroupRules([])[field.id] },
      page.values,
      [field.id]
    )
    if (formErrors) {
      // The heading's caption is the delivery group's name, which the form
      // didn't send
      const { resource } = await readDeliveryGroupToChange(
        client,
        deliveryGroupId
      )
      return showForm(h, {
        ...page,
        name: readDeliveryGroup(resource).name,
        formErrors
      })
    }

    let saved
    try {
      saved = await client.patch(
        recordPath('delivery-groups', deliveryGroupId),
        {
          body: changeDocument(deliveryGroupId, field.id, values[field.id]),
          revision: page.revision,
          schema: deliveryGroupDocument
        }
      )
    } catch (error) {
      return refusedPage({ error, request, h, field, answer, page })
    }

    return finishSave(request, h, {
      message: `Delivery group changed. Its name is ${saved.body.data.attributes.name}`,
      address: deliveryGroupAddress(deliveryGroupId)
    })
  }
}

function routesFor(field) {
  const path = `/admin/delivery-groups/{deliveryGroupId}/${field.slug}`
  const params = { deliveryGroupId: uuidSchema }

  return [
    {
      method: 'GET',
      path,
      options: adminOptions({ params }),
      handler: pageHandler(field)
    },
    {
      method: 'POST',
      path,
      options: adminOptions({
        params,
        form: { revision: revisionField, [field.id]: formField }
      }),
      handler: saveHandler(field)
    }
  ]
}

/**
 * The GET and POST routes of every change page.
 */
export const changeDeliveryGroupRoutes = changeableFields.flatMap(routesFor)
