import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { invalidResponseError } from '#/server/common/helpers/catalogue-api/errors.js'
import { listAll } from '#/server/common/helpers/catalogue-api/list-all.js'
import { recordPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { logRecordSaved } from '#/server/common/helpers/logging/record-saved-event.js'
import { checkForm } from './admin-form.js'
import { rememberMessage } from './admin-message.js'
import { redirectTo } from './admin-pages.js'

/**
 * What the pages that add or change a record share (UI-PAGES.md section 6):
 * reading a record to change it, reading every record of a list for the
 * choices, adding one, and what every save does at the end.
 */

function isNamed({ attributes }) {
  return typeof attributes?.name === 'string'
}

/**
 * Every record of a paged list that has a name, for the radios of a choice:
 * read to the end of its pages (UD24), and afresh each time, so an
 * administrator never misses one that was added a moment ago.
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {string} path - the list's API path, such as /v1/organisations
 * @returns {Promise<{ id: string, name: string }[]>}
 */
export async function loadNamedRecords(client, path) {
  const { data } = await listAll(client, path)

  return data
    .filter(isNamed)
    .map(({ id, attributes }) => ({ id, name: attributes.name }))
}

/**
 * Reads a record to change it: its resource, and the revision (its ETag) that
 * the save sends back as `If-Match`, so a change someone else made first is
 * never lost (UD6). An answer with no revision can't be saved safely, so it
 * is treated as one the UI can't use.
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {string} collection - a fixed collection name, such as organisations
 * @param {string} id - the record's ID, from a validated address
 * @param {import('joi').Schema} schema - checks the answer
 * @returns {Promise<{ resource: object, revision: number }>}
 */
export async function readRecordToChange(client, collection, id, schema) {
  const { body, revision } = await client.get(recordPath(collection, id), {
    schema
  })
  if (revision === null) {
    throw invalidResponseError('GET', ['etag: missing'])
  }

  return { resource: body.data, revision }
}

/**
 * Adds a record: checks the answers, then sends them, and the API checks them
 * again. A problem with an answer shows the page again with the answers kept
 * (`showForm`); anything else the API says is rethrown, for the problem page.
 * @param {object} options
 * @param {import('@hapi/hapi').Request} options.request
 * @param {Record<string, import('joi').Schema>} options.rules - one for each field
 * @param {string[]} options.fieldIds - the fields in the order of the page
 * @param {string} options.path - the API path to POST to
 * @param {(values: Record<string, string>) => object} options.createBody
 * @param {import('joi').Schema} options.schema - checks the answer
 * @param {Record<string, object>} options.apiFields - where the API's field
 * errors are shown, for `formErrorsFrom`
 * @param {(formErrors: object) => unknown} options.showForm - the page again
 * @param {(values: Record<string, string>, body: object) => unknown} options.finish
 * - what to do when the record is added, with the answers and the API's answer
 */
export async function addRecord({
  request,
  rules,
  fieldIds,
  path,
  createBody,
  schema,
  apiFields,
  showForm,
  finish
}) {
  const { values, formErrors } = checkForm(rules, request.payload, fieldIds)
  if (formErrors) {
    return showForm(formErrors)
  }

  let added
  try {
    added = await request.catalogueApi.post(path, {
      body: createBody(values),
      schema
    })
  } catch (error) {
    const apiErrors = formErrorsFrom(error, apiFields)
    if (!apiErrors) {
      throw error
    }
    return showForm(apiErrors)
  }

  return finish(values, added.body)
}

/**
 * What every save does at the end: forgets the cached names or list that the
 * change makes out of date, so it shows at once, tells the next page what
 * happened, and sends the user there (post, redirect, get).
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {object} saved
 * @param {string} saved.message - for the success banner
 * @param {string} saved.address - the page to go to
 * @param {() => void} saved.dropCache - drops what the change makes out of date
 * @param {{ action: string, record: Record<string, string> }} [saved.logged] -
 * what to log about the save: a fixed action and identifiers only, never what
 * was typed (see logRecordSaved)
 */
export function finishSave(
  request,
  h,
  { message, address, dropCache, logged }
) {
  dropCache()
  if (logged) {
    logRecordSaved(request, logged)
  }
  rememberMessage(request, message)
  return redirectTo(h, address)
}
