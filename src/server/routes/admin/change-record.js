import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import {
  recordPath,
  uuidSchema
} from '#/server/common/helpers/catalogue-api/path-patterns.js'
import {
  checkForm,
  formField,
  revisionField
} from '#/server/common/helpers/forms/form-checks.js'
import { renderForm } from './admin-form-page.js'
import { readRecordToChange } from '#/server/common/helpers/forms/form-records.js'
import { finishSave } from './admin-save.js'
import { adminOptions } from './admin-route.js'
import { conflictErrors } from '#/server/common/helpers/forms/change-conflict.js'

const noChoices = async () => ({})

function itemAddress(record, id) {
  return `${record.addressBase}/${id}`
}

function showForm(h, record, page) {
  const { field, id, name, revision, values, formErrors, choices } = page

  return renderForm(
    h,
    {
      pageTitle: field.question,
      caption: name,
      formAction: `${itemAddress(record, id)}/${field.slug}`,
      backHref: itemAddress(record, id),
      submitText: record.submitText,
      revision,
      ...record.buildFormPage({ field, values, formErrors, choices })
    },
    formErrors
  )
}

function loadChoicesFor(record, client, field) {
  return (record.loadChoices ?? noChoices)(client, field)
}

function pageHandler(record, field) {
  return async function showChangePage(request, h) {
    const client = request.catalogueApi
    const id = request.params[record.paramName]
    const [{ resource, revision }, choices] = await Promise.all([
      readRecordToChange(client, record.collection, id, record.schema),
      loadChoicesFor(record, client, field)
    ])
    const values = record.readValues(resource)

    return showForm(h, record, {
      field,
      id,
      name: values.name,
      revision,
      values,
      formErrors: null,
      choices
    })
  }
}

async function refusedPage(record, { error, request, h, answer, page }) {
  const { field } = page
  const isConflict =
    error instanceof CatalogueApiError && error.kind === errorKinds.revision
  const isFieldError =
    error instanceof CatalogueApiError && error.kind === errorKinds.field
  if (!isConflict && !isFieldError) {
    throw error
  }

  const { resource, revision } = await readRecordToChange(
    request.catalogueApi,
    record.collection,
    page.id,
    record.schema
  )
  const saved = record.readValues(resource)
  const formErrors = isConflict
    ? conflictErrors({
        field,
        answer,
        saved: saved[field.id],
        savedLabel: record.savedLabel?.(field, saved[field.id], page.choices),
        title: record.conflictTitle
      })
    : formErrorsFrom(error, record.apiFieldsFor(field, saved))
  if (!formErrors) {
    throw error
  }

  return showForm(h, record, {
    ...page,
    name: saved.name,
    revision: isConflict ? revision : page.revision,
    formErrors
  })
}

function saveHandler(record, field) {
  return async function saveChange(request, h) {
    const client = request.catalogueApi
    const id = request.params[record.paramName]
    const answer = request.payload[field.id] ?? ''
    const choices = await loadChoicesFor(record, client, field)
    const page = {
      field,
      id,
      name: '',
      revision: Number(request.payload.revision),
      values: { [field.id]: answer },
      choices
    }

    const { values, formErrors } = checkForm(
      { [field.id]: record.ruleFor(field, choices) },
      page.values,
      [field.id]
    )
    if (formErrors) {
      const { resource } = await readRecordToChange(
        client,
        record.collection,
        id,
        record.schema
      )
      return showForm(h, record, {
        ...page,
        name: record.readValues(resource).name,
        formErrors
      })
    }

    let saved
    try {
      saved = await client.patch(recordPath(record.collection, id), {
        body: record.changeDocument(id, field.id, values[field.id]),
        revision: page.revision,
        schema: record.schema
      })
    } catch (error) {
      return refusedPage(record, { error, request, h, answer, page })
    }

    return finishSave(request, h, {
      message: record.changedMessage(saved.body.data.attributes.name),
      address: itemAddress(record, id),
      dropCache: record.dropCache,
      ...(record.changedAction
        ? {
            logged: {
              action: record.changedAction,
              record: { type: record.recordType, id }
            }
          }
        : {})
    })
  }
}

function routesFor(record, field) {
  const path = `${record.addressBase}/{${record.paramName}}/${field.slug}`
  const params = { [record.paramName]: uuidSchema }

  return [
    {
      method: 'GET',
      path,
      options: adminOptions({ params }),
      handler: pageHandler(record, field)
    },
    {
      method: 'POST',
      path,
      options: adminOptions({
        params,
        form: { revision: revisionField, [field.id]: formField }
      }),
      handler: saveHandler(record, field)
    }
  ]
}

export function createChangeRoutes(record) {
  return record.fields.flatMap((field) => routesFor(record, field))
}
