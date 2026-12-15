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

export const findPageController = {
  method: 'GET',
  path: findAddress,
  options: adminOptions(),
  handler(request, h) {
    forgetPeople(request)
    return showForm(h, { value: '', formErrors: null })
  }
}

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
