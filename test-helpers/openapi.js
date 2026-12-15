import { readFileSync } from 'node:fs'
import yaml from 'js-yaml'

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

export function hasOperation(path, method) {
  return Boolean(openApi.paths[path]?.[method])
}

function exampleHeaders(response) {
  return Object.fromEntries(
    Object.entries(response.headers ?? {}).map(([name, header]) => [
      name.toLowerCase(),
      String(resolve(header).example)
    ])
  )
}

export function exampleResponse(path, method, status, exampleName) {
  const response = resolve(operationOf(path, method).responses?.[status])
  const examples = response?.content?.[jsonApiMediaType]?.examples
  if (!examples) {
    throw new Error(
      `The pinned contract has no example for ${method} ${path} ${status}`
    )
  }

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

export function errorCodesInContract() {
  return collectErrorCodes(openApi, new Set())
}
