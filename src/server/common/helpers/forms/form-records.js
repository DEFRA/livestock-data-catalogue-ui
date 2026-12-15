import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { invalidResponseError } from '#/server/common/helpers/catalogue-api/errors.js'
import { listAll } from '#/server/common/helpers/catalogue-api/list-all.js'
import { recordPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { checkForm } from './form-checks.js'

function isNamed({ attributes }) {
  return typeof attributes?.name === 'string'
}

export async function loadNamedRecords(client, path) {
  const { data } = await listAll(client, path)

  return data
    .filter(isNamed)
    .map(({ id, attributes }) => ({ id, name: attributes.name }))
}

export async function readRecordToChange(client, collection, id, schema) {
  const { body, revision } = await client.get(recordPath(collection, id), {
    schema
  })
  if (revision === null) {
    throw invalidResponseError('GET', ['etag: missing'])
  }

  return { resource: body.data, revision }
}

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
