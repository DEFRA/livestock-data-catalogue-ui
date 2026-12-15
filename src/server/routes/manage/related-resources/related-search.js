import Joi from 'joi'

import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import {
  dataAssetIdentifierPattern,
  dataAssetPath
} from '#/server/common/helpers/catalogue-api/path-patterns.js'
import {
  dataAssetDocument,
  dataAssetListDocument
} from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { readSearchQuery } from '../../data-assets/search-query.js'

export const searchParameter = 'q'
export const maxResults = 10
const requested = maxResults + 1
const identifierSearchField = { 'filter[search]': { id: searchParameter } }
const text = Joi.string().allow('')

export const searchQuery = {
  [searchParameter]: Joi.alternatives().try(text, Joi.array().items(text))
}

export const noWordsMessage =
  "Enter words from the data asset's title or description, or its identifier"

const defaultLabel = 'Search for a data asset'
const searchHint =
  'Enter words from its title or description, or its identifier'
const refineHeading = 'Refine your search'

function viewBaseFor(label) {
  return { label, hint: searchHint, buttonText: 'Search' }
}

function startView(base) {
  return { ...base, words: '', error: null, result: null, hidesForm: true }
}

function errorView(base, words, error) {
  return { ...startView(base), words, error }
}

function noMatchView(base, words) {
  return {
    ...startView(base),
    words,
    result: {
      text: `No data assets match “${words}”. Check the spelling or try other words.`
    }
  }
}

function resultsView(base, words, total) {
  return {
    ...base,
    words,
    error: null,
    hidesForm: false,
    result:
      total > maxResults
        ? {
            heading: refineHeading,
            text: `Showing the first ${maxResults} of ${total.toLocaleString('en-GB')} matches. Add more words to narrow your search.`
          }
        : null
  }
}

async function findByIdentifier(client, words, identifier) {
  const candidate = words.toUpperCase()
  if (!dataAssetIdentifierPattern.test(candidate) || candidate === identifier) {
    return null
  }

  try {
    const { body } = await client.get(dataAssetPath(candidate), {
      schema: dataAssetDocument
    })
    return body.data
  } catch (error) {
    if (
      error instanceof CatalogueApiError &&
      error.kind === errorKinds.notFound
    ) {
      return null
    }
    throw error
  }
}

async function findByWords(client, words) {
  try {
    const { body } = await client.get('/v1/data-assets', {
      query: { 'filter[search]': words, 'page[size]': requested },
      schema: dataAssetListDocument
    })
    return { body, error: null }
  } catch (error) {
    const formErrors = formErrorsFrom(error, identifierSearchField)
    if (formErrors === null) {
      throw error
    }
    return { body: null, error: formErrors.fieldErrors[searchParameter].text }
  }
}

function choiceOf({ id, attributes }) {
  return { value: id, text: attributes.titleName, hint: id }
}

function resultsOf({ body, found, identifier }) {
  const matches = body.data.filter(({ id }) => id !== identifier)
  const hasSelf = matches.length !== body.data.length
  const isNewMatch = found && !matches.some(({ id }) => id === found.id)
  const ordered = found
    ? [found, ...matches.filter(({ id }) => id !== found.id)]
    : matches

  return {
    choices: ordered.slice(0, maxResults).map(choiceOf),
    total: body.meta.total - (hasSelf ? 1 : 0) + (isNewMatch ? 1 : 0)
  }
}

export function createDataAssetSearch({
  label = defaultLabel,
  canChoose = () => true
} = {}) {
  const base = viewBaseFor(label)

  return async function runSearch({ client, query, identifier }) {
    if (!Object.hasOwn(query, searchParameter)) {
      return { choices: [], view: startView(base) }
    }

    const { searchWords: words, searchWordsError } = readSearchQuery(query)
    const error = words === '' ? noWordsMessage : searchWordsError
    if (error) {
      return { choices: [], view: errorView(base, words, error) }
    }

    const [found, { body, error: apiError }] = await Promise.all([
      findByIdentifier(client, words, identifier),
      findByWords(client, words)
    ])
    if (apiError) {
      return { choices: [], view: errorView(base, words, apiError) }
    }

    const { choices, total } = resultsOf({
      body,
      found: found && canChoose(found) ? found : null,
      identifier
    })
    return {
      choices,
      view:
        choices.length === 0
          ? noMatchView(base, words)
          : resultsView(base, words, total)
    }
  }
}

export const searchDataAssets = createDataAssetSearch()
