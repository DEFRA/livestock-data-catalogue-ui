import { statusCodes } from '#/server/common/constants/status-codes.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { directoryUserListDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import {
  checkForm,
  formField
} from '#/server/common/helpers/forms/form-checks.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import { adminOptions } from '../admin-route.js'
import {
  directoryUnavailablePage,
  isDirectoryUnavailable
} from './directory-pages.js'
import { nameRule, searchApiFields } from './people-fields.js'
import {
  directorySearchPath,
  findAddress,
  peopleAddress,
  resultsAddress
} from './people-paths.js'
import { forgetPeople, rememberSearch } from './registration-state.js'

const findTitle = 'Find a person in Microsoft Entra ID'
const nameFieldId = 'name'

function showForm(h, { value, formErrors }) {
  const view = h.view('admin/people/find', {
    pageTitle: findTitle,
    hasErrors: formErrors !== null,
    errorSummary: formErrors?.errorSummary ?? [],
    formAction: findAddress,
    backHref: peopleAddress,
    input: {
      id: nameFieldId,
      name: nameFieldId,
      value,
      label: {
        text: findTitle,
        classes: 'govuk-label--l',
        isPageHeading: true
      },
      hint: { text: 'Enter at least 2 characters of their name' },
      spellcheck: false,
      autocomplete: 'off',
      ...(formErrors
        ? { errorMessage: formErrors.fieldErrors[nameFieldId] }
        : {})
    }
  })
  return formErrors ? view.code(statusCodes.badRequest) : view
}

/**
 * The page to find someone in Microsoft Entra ID (UI-PAGES.md section 6.4). It
 * never shows an earlier name, which is personal data.
 */
export const findPageController = {
  method: 'GET',
  path: findAddress,
  options: adminOptions(),
  handler(request, h) {
    // Starting again: nothing found or chosen before is kept
    forgetPeople(request)
    return showForm(h, { value: '', formErrors: null })
  }
}

/**
 * Asks the API to search Microsoft Entra ID. The name is in the body of a
 * POST, never an address (UD10). Nothing is saved by the search.
 * @returns {Promise<import('./registration-state.js').FoundPerson[]>}
 */
async function searchDirectory(client, searchText) {
  const { body } = await client.post(directorySearchPath, {
    body: {
      data: {
        type: 'directoryUserSearches',
        attributes: { searchText }
      }
    },
    schema: directoryUserListDocument
  })

  return body.data.map(({ id, attributes }) => ({
    id,
    name: attributes.name,
    emailAddress: attributes.emailAddressReference ?? null
  }))
}

/**
 * Finds the people whose names match. The words must be 2 to 100 characters,
 * as the API says; the people found are kept in the user's session for the
 * next page (the name is in no address), and the user goes on to choose one.
 * When the directory can't be reached, nobody has been found, and the page
 * says so.
 */
export const findController = {
  method: 'POST',
  path: findAddress,
  options: adminOptions({ form: { [nameFieldId]: formField } }),
  async handler(request, h) {
    const typed = request.payload[nameFieldId] ?? ''
    const { values, formErrors } = checkForm(
      { [nameFieldId]: nameRule },
      { [nameFieldId]: typed },
      [nameFieldId]
    )
    if (formErrors) {
      return showForm(h, { value: typed, formErrors })
    }

    let results
    try {
      results = await searchDirectory(request.catalogueApi, values[nameFieldId])
    } catch (error) {
      if (isDirectoryUnavailable(error)) {
        return directoryUnavailablePage(request, h, error)
      }

      const apiErrors = formErrorsFrom(error, searchApiFields)
      if (!apiErrors) {
        throw error
      }
      return showForm(h, { value: typed, formErrors: apiErrors })
    }

    rememberSearch(request, { searchText: values[nameFieldId], results })
    return redirectTo(h, resultsAddress)
  }
}
