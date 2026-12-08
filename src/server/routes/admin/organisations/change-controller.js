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
import { organisationDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { checkForm, formField, revisionField } from '../admin-form.js'
import { adminOptions } from '../admin-route.js'
import { conflictErrors } from '../change-conflict.js'
import {
  allowListsOf,
  loadOrganisationChoices,
  savedChoiceName
} from './organisation-choices.js'
import { changeDocument, readOrganisation } from './organisation-documents.js'
import {
  apiFieldsFor,
  organisationFields,
  organisationRules
} from './organisation-fields.js'
import { buildFormPage } from './organisation-form-page.js'
import { organisationAddress } from './organisation-paths.js'
import { readOrganisationToChange } from './organisation-read.js'
import { finishSave } from './organisation-saved.js'

/**
 * One question page for each field of an organisation (UI-PAGES.md section
 * 6.2): the question is the page's heading, the organisation's name is the
 * caption, and the revision the user opened it at is kept in a hidden field and
 * sent back as `If-Match` (UD6).
 */

const submitText = 'Save organisation'
const conflictTitle =
  'Someone else changed this organisation after you opened this page'

function needsOf(field) {
  return {
    types: field.id === 'organisationType',
    parents: field.id === 'parentOrganisation'
  }
}

function showForm(h, page) {
  const { field, organisationId, name, revision, values, formErrors, choices } =
    page
  const view = h.view('admin/form', {
    pageTitle: field.question,
    caption: name,
    formAction: `${organisationAddress(organisationId)}/${field.slug}`,
    backHref: organisationAddress(organisationId),
    submitText,
    revision,
    ...buildFormPage({
      fieldIds: [field.id],
      values,
      formErrors,
      choices,
      isPageHeading: true
    })
  })
  return formErrors ? view.code(statusCodes.badRequest) : view
}

function pageHandler(field) {
  return async function showChangePage(request, h) {
    const client = request.catalogueApi
    const { organisationId } = request.params
    const [{ resource, revision }, choices] = await Promise.all([
      readOrganisationToChange(client, organisationId),
      loadOrganisationChoices(client, needsOf(field))
    ])
    const values = readOrganisation(resource)

    return showForm(h, {
      field,
      organisationId,
      name: values.name,
      revision,
      values,
      formErrors: null,
      choices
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

  const { resource, revision } = await readOrganisationToChange(
    request.catalogueApi,
    page.organisationId
  )
  const saved = readOrganisation(resource)
  const formErrors = isConflict
    ? conflictErrors({
        field,
        answer,
        saved: saved[field.id],
        savedLabel: savedChoiceName(field, saved[field.id], page.choices),
        title: conflictTitle
      })
    : formErrorsFrom(
        error,
        apiFieldsFor([field.id], { organisation: saved.name })
      )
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
    const { organisationId } = request.params
    const answer = request.payload[field.id] ?? ''
    const choices = await loadOrganisationChoices(client, needsOf(field))
    const page = {
      field,
      organisationId,
      name: '',
      revision: Number(request.payload.revision),
      values: { [field.id]: answer },
      choices
    }

    const rule = organisationRules(allowListsOf(choices))[field.id]
    const { values, formErrors } = checkForm(
      { [field.id]: rule },
      page.values,
      [field.id]
    )
    if (formErrors) {
      // The heading's caption is the organisation's name, which the form
      // didn't send
      const { resource } = await readOrganisationToChange(
        client,
        organisationId
      )
      return showForm(h, {
        ...page,
        name: readOrganisation(resource).name,
        formErrors
      })
    }

    let saved
    try {
      saved = await client.patch(recordPath('organisations', organisationId), {
        body: changeDocument(organisationId, field.id, values[field.id]),
        revision: page.revision,
        schema: organisationDocument
      })
    } catch (error) {
      return refusedPage({ error, request, h, field, answer, page })
    }

    return finishSave(request, h, {
      message: `Organisation changed. Its name is ${saved.body.data.attributes.name}`,
      address: organisationAddress(organisationId)
    })
  }
}

function routesFor(field) {
  const path = `/admin/organisations/{organisationId}/${field.slug}`
  const params = { organisationId: uuidSchema }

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
export const changeOrganisationRoutes = organisationFields.flatMap(routesFor)
