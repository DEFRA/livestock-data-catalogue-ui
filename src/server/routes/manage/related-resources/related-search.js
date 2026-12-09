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

/**
 * The search to choose the data asset a resource is related to (UI-PAGES.md
 * section 5.9, UD14), which follows the GOV.UK search pattern: a search box,
 * and, only when the search finds something, radios of at most 10 results. A
 * catalogue has too many data assets for radios of every one.
 *
 * - The search shows only data assets the user can see, because it asks the
 *   API, which decides what they can see (the same list as the search page), and
 *   never the data asset itself.
 * - Words that are an identifier find that data asset, because the API's search
 *   matches only words in titles, keywords and descriptions. It is found by
 *   asking for it, which the API answers only for a data asset the user can see.
 * - Nothing searched yet shows only the search box. Words that find nothing say
 *   so, with the words. More than 10 matches show the first 10 and ask the user
 *   to refine the search.
 *
 * The search words are in the address of a GET form, so they are never logged
 * (the request log keeps the path only). The form that saves sends the same
 * words back in a hidden field of its body, so the answer is checked against the
 * results the user saw and the words are never in the address of a request that
 * changes anything.
 */

export const searchParameter = 'q'
export const maxResults = 10
// One more than is shown, so a match of the data asset itself, which is left
// out, doesn't make 10 matches look like fewer
const requested = maxResults + 1
const identifierSearchField = { 'filter[search]': { id: searchParameter } }
const text = Joi.string().allow('')

/**
 * For a route's `query`: the search words, once or more than once (more than
 * once counts as no search words, as on the search page).
 */
export const searchQuery = {
  [searchParameter]: Joi.alternatives().try(text, Joi.array().items(text))
}

export const noWordsMessage =
  "Enter words from the data asset's title or description, or its identifier"

const defaultLabel = 'Search for a data asset'
const searchHint =
  'Enter words from its title or description, or its identifier'
const refineHeading = 'Refine your search'

/**
 * The words around the search box, which a page that searches for something
 * else changes (the data asset that replaces another).
 * @param {string} label
 * @returns {{ label: string, hint: string, buttonText: string }}
 */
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

/**
 * The data asset whose identifier the words are, if the user can see it. The
 * identifier may be typed in lower case. Asking for the data asset itself is
 * pointless, because it is left out.
 */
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
    // One the user can't see is the same as one that isn't there (A3)
    if (
      error instanceof CatalogueApiError &&
      error.kind === errorKinds.notFound
    ) {
      return null
    }
    throw error
  }
}

/**
 * The API's search. It also refuses search words over 100 characters, counting
 * them its own way, which the page shows as it shows its own check; any other
 * error is for the problem page.
 */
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

/**
 * What a search found: the data asset the words are the identifier of first,
 * then the matches, without the data asset itself, at most 10, and how many
 * there are.
 */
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

/**
 * Makes the search for a page's `search` (see question-context.js): the data
 * assets that match words, or that have an identifier the words are, which are
 * the choices of the page's radios, and what the page shows around them.
 * @param {object} [options]
 * @param {string} [options.label] - the search box's label
 * @param {(dataAsset: object) => boolean} [options.canChoose] - whether a data
 * asset found by its identifier may be chosen. A draft the user manages is found
 * that way (it is not in the API's search), which a related resource may be and a
 * replacement may not
 * @returns {(details: { client: object, query: Record<string, unknown>, identifier: string }) => Promise<{ choices: { value: string, text: string, hint: string }[], view: object }>}
 * what to offer as radios, and what the page shows around them. `query` holds the
 * words (`q`): the address's query for a GET, and the form's body for a POST. The data asset
 * the page is about (`identifier`) is never one of the results
 */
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

/** The search for the data asset a resource is related to (section 5.9) */
export const searchDataAssets = createDataAssetSearch()
