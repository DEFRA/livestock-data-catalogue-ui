import { statusCodes } from '#/server/common/constants/status-codes.js'
import { CatalogueApiError } from '#/server/common/helpers/catalogue-api/errors.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { personDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import {
  checkForm,
  formField
} from '#/server/common/helpers/forms/form-checks.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import { adminOptions } from '../admin-route.js'
import { loadOrganisationChoices } from '../organisations/organisation-choices.js'
import {
  alreadyRegisteredPage,
  directoryUnavailablePage,
  isDirectoryUnavailable,
  notInDirectoryPage
} from './directory-pages.js'
import {
  organisationFieldId,
  organisationRule,
  personFieldId,
  registerApiFields
} from './people-fields.js'
import {
  findAddress,
  peoplePath,
  registerAddress,
  registeredAddress,
  resultsAddress
} from './people-paths.js'
import {
  forgetPeople,
  readChosen,
  readSearch,
  rememberRegistered
} from './registration-state.js'

const notInDirectoryCode = 'PERSON_NOT_IN_DIRECTORY'
const alreadyRegisteredCode = 'PERSON_ALREADY_REGISTERED'
const asksForOrganisations = { types: false, parents: true }
const addOrganisationAddress = '/admin/organisations/add'

function showRegister(h, { person, organisations, formErrors }) {
  const title = `Which organisation does ${person.name} work for?`
  const view = h.view('admin/people/register', {
    pageTitle: title,
    hasErrors: formErrors !== null,
    errorSummary: formErrors?.errorSummary ?? [],
    formAction: registerAddress,
    backHref: findAddress,
    // The person this page was made for. The save registers them only if the
    // form still names the person the session holds, so a form from another
    // tab or an earlier choice can never register someone else. The Object ID
    // sent to the API is always the session's
    personFieldId,
    chosenId: person.id,
    hasOrganisations: organisations.length > 0,
    addOrganisationHref: addOrganisationAddress,
    radios: {
      idPrefix: organisationFieldId,
      name: organisationFieldId,
      fieldset: {
        legend: {
          text: title,
          classes: 'govuk-fieldset__legend--l',
          isPageHeading: true
        }
      },
      items: organisations.map(({ id, name }) => ({ value: id, text: name })),
      ...(formErrors
        ? { errorMessage: formErrors.fieldErrors[organisationFieldId] }
        : {})
    }
  })
  return formErrors ? view.code(statusCodes.badRequest) : view
}

/**
 * The page to choose the organisation the person works for (UI-PAGES.md section
 * 6.4): every organisation, read to the end of its pages (UD24). Without a
 * person chosen, the user goes back to choose one.
 */
export const registerPageController = {
  method: 'GET',
  path: registerAddress,
  options: adminOptions(),
  async handler(request, h) {
    const person = readChosen(request)
    if (person === null) {
      return redirectTo(h, readSearch(request) ? resultsAddress : findAddress)
    }

    const { organisations } = await loadOrganisationChoices(
      request.catalogueApi,
      asksForOrganisations
    )
    return showRegister(h, { person, organisations, formErrors: null })
  }
}

function registrationDocument(entraObjectId, organisationId) {
  return {
    data: {
      type: 'people',
      attributes: { entraObjectId },
      relationships: {
        organisation: { data: { type: 'organisations', id: organisationId } }
      }
    }
  }
}

/**
 * What to show when the API refused the registration. The directory being
 * unreachable, the person having left it and the person already being
 * registered are pages that explain, not field errors: nothing on the form is
 * wrong, and nobody has been registered by this save. What was found is
 * forgotten when it is out of date. A problem with the organisation shows on
 * its question. Anything the page didn't expect is rethrown, as the problem
 * page.
 */
function refusedPage({ error, request, h, person, organisations }) {
  if (isDirectoryUnavailable(error)) {
    return directoryUnavailablePage(request, h, error)
  }
  if (error instanceof CatalogueApiError && error.hasCode(notInDirectoryCode)) {
    forgetPeople(request)
    return notInDirectoryPage(h)
  }
  if (
    error instanceof CatalogueApiError &&
    error.hasCode(alreadyRegisteredCode)
  ) {
    forgetPeople(request)
    return alreadyRegisteredPage(h, person.name)
  }

  const formErrors = formErrorsFrom(error, registerApiFields)
  if (!formErrors) {
    throw error
  }

  return showRegister(h, { person, organisations, formErrors })
}

/**
 * Registers the chosen person with the organisation. Their Object ID comes
 * from the session, never from the form. When the directory can't be reached
 * nobody is registered, and the page says so. After registering, the user
 * goes to the outcome page, and the search is forgotten.
 */
export const registerController = {
  method: 'POST',
  path: registerAddress,
  options: adminOptions({
    form: { [personFieldId]: formField, [organisationFieldId]: formField }
  }),
  async handler(request, h) {
    const person = readChosen(request)
    if (person === null) {
      return redirectTo(h, readSearch(request) ? resultsAddress : findAddress)
    }
    if (request.payload[personFieldId] !== person.id) {
      // The form was made for someone else, such as in another tab, before the
      // user chose again. Nobody is registered: the page shows who is chosen now
      return redirectTo(h, registerAddress)
    }

    const client = request.catalogueApi
    const { organisations } = await loadOrganisationChoices(
      client,
      asksForOrganisations
    )
    if (organisations.length === 0) {
      // There is nothing to choose: the page says to add an organisation first
      return redirectTo(h, registerAddress)
    }

    const { values, formErrors } = checkForm(
      {
        [organisationFieldId]: organisationRule(
          organisations.map(({ id }) => id)
        )
      },
      { [organisationFieldId]: request.payload[organisationFieldId] ?? '' },
      [organisationFieldId]
    )
    if (formErrors) {
      return showRegister(h, { person, organisations, formErrors })
    }

    try {
      await client.post(peoplePath, {
        body: registrationDocument(person.id, values[organisationFieldId]),
        schema: personDocument
      })
    } catch (error) {
      return refusedPage({ error, request, h, person, organisations })
    }

    rememberRegistered(request, person.name)
    return redirectTo(h, registeredAddress)
  }
}
