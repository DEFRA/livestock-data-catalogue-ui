import { readFileSync } from 'node:fs'
import yaml from 'js-yaml'

/**
 * Reads the pinned copy of the backend's OpenAPI document, so tests stub the
 * backend with the examples the backend's own tests keep in step with its
 * routes (UD17). Update the copy on purpose: see contracts/backend/README.md.
 */

const contractPath = new URL(
  '../contracts/backend/openapi.yaml',
  import.meta.url
)
const jsonApiMediaType = 'application/vnd.api+json'
const referencePrefix = '#/'

export const openApi = yaml.load(readFileSync(contractPath, 'utf8'))

function resolve(node) {
  if (!node?.$ref) {
    return node
  }

  if (!node.$ref.startsWith(referencePrefix)) {
    throw new Error(
      `Only references inside the document are read: ${node.$ref}`
    )
  }

  const target = node.$ref
    .slice(referencePrefix.length)
    .split('/')
    .reduce((parent, key) => parent?.[key], openApi)
  if (!target) {
    throw new Error(`The pinned contract has no ${node.$ref}`)
  }
  return resolve(target)
}

function operationOf(path, method) {
  const operation = openApi.paths[path]?.[method]
  if (!operation) {
    throw new Error(`The pinned contract has no ${method} ${path}`)
  }
  return operation
}

/**
 * Whether the pinned contract has this operation.
 * @param {string} path - for example /v1/me
 * @param {string} method - lower case, for example get
 * @returns {boolean}
 */
export function hasOperation(path, method) {
  return Boolean(openApi.paths[path]?.[method])
}

/**
 * The headers a response documents, with the example value of each.
 */
function exampleHeaders(response) {
  return Object.fromEntries(
    Object.entries(response.headers ?? {}).map(([name, header]) => [
      name.toLowerCase(),
      String(resolve(header).example)
    ])
  )
}

/**
 * A response example from the pinned contract, in the form `fetch` returns it.
 * @param {string} path - for example /v1/me
 * @param {string} method - lower case, for example get
 * @param {string|number} status - for example 200
 * @param {string} [exampleName] - the example's name; the first if left out
 * @returns {{ body: object, init: { status: number, headers: object } }}
 */
export function exampleResponse(path, method, status, exampleName) {
  const response = resolve(operationOf(path, method).responses?.[status])
  const examples = response?.content?.[jsonApiMediaType]?.examples
  if (!examples) {
    throw new Error(
      `The pinned contract has no example for ${method} ${path} ${status}`
    )
  }

  // An example can be a reference to one of the document's shared examples
  const example = resolve(
    exampleName ? examples[exampleName] : Object.values(examples)[0]
  )
  if (!example) {
    throw new Error(
      `The pinned contract has no example ${exampleName} for ${method} ${path} ${status}`
    )
  }

  return {
    body: structuredClone(example.value),
    init: {
      status: Number(status),
      headers: {
        'content-type': jsonApiMediaType,
        ...exampleHeaders(response)
      }
    }
  }
}

/**
 * Turns an example into the arguments `fetchMock.mockResponseOnce` takes.
 * @param {ReturnType<typeof exampleResponse>} example
 * @param {object} [headers] - more headers, such as an ETag
 * @returns {[string, { status: number, headers: object }]}
 */
export function asFetchResponse({ body, init }, headers = {}) {
  return [
    JSON.stringify(body),
    { ...init, headers: { ...init.headers, ...headers } }
  ]
}

function collectErrorCodes(node, codes) {
  if (Array.isArray(node)) {
    for (const item of node) {
      collectErrorCodes(item, codes)
    }
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'x-error-codes') {
        value.forEach((code) => codes.add(code))
      } else {
        collectErrorCodes(value, codes)
      }
    }
  }
  return codes
}

/**
 * Every error code the pinned contract says an operation can send, so a test
 * fails when the backend adds a code the UI has no meaning for (UD7).
 * @returns {Set<string>}
 */
export function errorCodesInContract() {
  return collectErrorCodes(openApi, new Set())
}
