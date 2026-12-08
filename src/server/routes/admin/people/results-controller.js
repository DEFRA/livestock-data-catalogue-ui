import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  checkForm,
  formField
} from '#/server/common/helpers/forms/form-checks.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import { adminOptions } from '../admin-route.js'
import { personFieldId, personRule } from './people-fields.js'
import { findAddress, registerAddress, resultsAddress } from './people-paths.js'
import { readSearch, rememberChoice } from './registration-state.js'

const resultsTitle = 'Choose the person'
const noMatchesTitle = 'No matches'
// The most the API returns from one search. At the limit there may be more
export const maxDirectoryMatches = 25

function radiosFor(search, { fieldErrors }) {
  return {
    idPrefix: personFieldId,
    name: personFieldId,
    fieldset: {
      legend: {
        text: resultsTitle,
        classes: 'govuk-fieldset__legend--l',
        isPageHeading: true
      }
    },
    items: search.results.map(({ id, name, emailAddress }) => ({
      value: id,
      text: name,
      ...(emailAddress ? { hint: { text: emailAddress } } : {})
    })),
    ...(fieldErrors ? { errorMessage: fieldErrors[personFieldId] } : {})
  }
}

/**
 * The page to choose the person (UI-PAGES.md section 6.4), from the people the
 * search found: each with their name as the label and their email address as
 * the hint, so people with the same name can be told apart (S03). With nobody,
 * the page is "No matches": it says so and links to search again.
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {object} page
 * @param {NonNullable<ReturnType<typeof readSearch>>} page.search
 * @param {import('#/server/common/helpers/forms/form-checks.js').FormErrors|null} page.formErrors
 */
function showResults(h, { search, formErrors }) {
  const hasResults = search.results.length > 0
  const view = h.view('admin/people/results', {
    pageTitle: hasResults ? resultsTitle : noMatchesTitle,
    hasErrors: formErrors !== null,
    errorSummary: formErrors?.errorSummary ?? [],
    searchText: search.searchText,
    hasResults,
    isLimited: search.results.length >= maxDirectoryMatches,
    maxMatches: maxDirectoryMatches,
    formAction: resultsAddress,
    backHref: findAddress,
    findHref: findAddress,
    radios: radiosFor(search, { fieldErrors: formErrors?.fieldErrors })
  })
  return formErrors ? view.code(statusCodes.badRequest) : view
}

/**
 * The people the search found. Without a search, the user goes to search.
 */
export const resultsPageController = {
  method: 'GET',
  path: resultsAddress,
  options: adminOptions(),
  handler(request, h) {
    const search = readSearch(request)
    return search === null
      ? redirectTo(h, findAddress)
      : showResults(h, { search, formErrors: null })
  }
}

/**
 * Chooses the person. Only one of the people the search found can be chosen,
 * and the Object ID is never taken from the form on its own: it has to be one
 * of the people kept in the session.
 */
export const chooseController = {
  method: 'POST',
  path: resultsAddress,
  options: adminOptions({ form: { [personFieldId]: formField } }),
  handler(request, h) {
    const search = readSearch(request)
    if (search === null || search.results.length === 0) {
      return redirectTo(h, findAddress)
    }

    const { values, formErrors } = checkForm(
      { [personFieldId]: personRule(search.results.map(({ id }) => id)) },
      { [personFieldId]: request.payload[personFieldId] ?? '' },
      [personFieldId]
    )
    if (formErrors) {
      return showResults(h, { search, formErrors })
    }

    rememberChoice(request, values[personFieldId])
    return redirectTo(h, registerAddress)
  }
}
