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

/**
 * One question page for each field of a record that can change (UI-PAGES.md
 * section 6): the question is the page's heading, the record's name is the
 * caption, and the revision the user opened it at is kept in a hidden field
 * and sent back as `If-Match` (UD6). On a 412 the page is shown again with the
 * user's answer kept and what is saved now. The organisation and delivery
 * group pages share this, and pass only what differs.
 *
 * @typedef {object} ChangeableRecord
 * @property {string} addressBase - the list's page, such as /admin/organisations
 * @property {string} paramName - the record's ID in the address, such as organisationId
 * @property {string} collection - the API's collection, such as organisations
 * @property {import('joi').Schema} schema - checks the API's answer
 * @property {{ id: string, slug: string, question: string }[]} fields - the
 * fields that have a change page
 * @property {string} submitText - the button
 * @property {string} conflictTitle - the error summary of a 412
 * @property {(name: string) => string} changedMessage - the success message
 * @property {() => void} dropCache - drops what a change makes out of date
 * @property {string} [changedAction] - the fixed action to log when a change
 * is saved, such as delivery-group-changed. Nothing is logged without it
 * @property {string} [recordType] - the record's JSON:API type, for the log
 * @property {(resource: object) => Record<string, string>} readValues - the
 * answers as the form holds them, with the record's `name`
 * @property {(client: object, field: object) => Promise<object>} [loadChoices]
 * - what the field offers as choices, if it offers any
 * @property {(field: object, choices: object) => import('joi').Schema} ruleFor
 * - how the field's answer is checked
 * @property {(page: { field: object, values: object, formErrors: object|null, choices: object }) => object} buildFormPage
 * - the components and the error summary
 * @property {(field: object, saved: Record<string, string>) => Record<string, object>} apiFieldsFor
 * - where the API's errors about the field are shown
 * @property {(field: object, saved: string, choices: object) => string|undefined} [savedLabel]
 * - what a saved choice is called
 * @property {(id: string, fieldId: string, value: string) => object} changeDocument
 */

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

/**
 * What to show when the API refused the change: a field error, or someone
 * else's change (412) with what is saved now. Anything else is the problem
 * page, so the error is rethrown.
 */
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
      // The heading's caption is the record's name, which the form didn't send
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

/**
 * The GET and POST routes of every change page of a record.
 * @param {ChangeableRecord} record
 */
export function createChangeRoutes(record) {
  return record.fields.flatMap((field) => routesFor(record, field))
}
