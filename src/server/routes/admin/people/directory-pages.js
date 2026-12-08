import { statusCodes } from '#/server/common/constants/status-codes.js'
import { CatalogueApiError } from '#/server/common/helpers/catalogue-api/errors.js'
import { findAddress, peopleAddress } from './people-paths.js'

/**
 * What the user sees when Microsoft Entra ID can't help (UI-PAGES.md sections
 * 3.2 and 6.4): the directory can't be reached, so nobody was found or
 * registered, or the person is no longer in it. Neither is a mistake on a
 * form, so neither is an error message on a field.
 */

const directoryUnavailableCode = 'DIRECTORY_UNAVAILABLE'
const problemTitle = 'Sorry, there is a problem with the service'
const directoryUnavailableDetail =
  'We could not reach Microsoft Entra ID. Nobody has been registered. Try again later.'
const notInDirectoryTitle = 'We cannot find this person in Microsoft Entra ID'

/**
 * Whether the API couldn't reach Microsoft Entra ID.
 * @param {unknown} error
 * @returns {boolean}
 */
export function isDirectoryUnavailable(error) {
  return (
    error instanceof CatalogueApiError &&
    error.hasCode(directoryUnavailableCode)
  )
}

/**
 * The problem page, saying that nobody was registered, with status 503. The
 * failure is logged with its code, never what was typed or found.
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {CatalogueApiError} error
 */
export function directoryUnavailablePage(request, h, error) {
  request.logger.error(
    { err: error },
    `The directory could not be reached on ${request.method.toUpperCase()} ${request.route.path}, so nobody was found or registered`
  )

  return h
    .view('error/problem', {
      pageTitle: problemTitle,
      problemDetail: directoryUnavailableDetail
    })
    .code(statusCodes.serviceUnavailable)
}

/**
 * The refusal page for a person who has left Microsoft Entra ID since they
 * were found: nothing on a form is wrong, so there is no error summary.
 * @param {import('@hapi/hapi').ResponseToolkit} h
 */
export function notInDirectoryPage(h) {
  return h
    .view('admin/people/refusal', {
      pageTitle: notInDirectoryTitle,
      heading: notInDirectoryTitle,
      explanation:
        'They may have left Defra, or their account may have changed. Nobody has been registered.',
      links: [{ text: 'Find a person', href: findAddress }]
    })
    .code(statusCodes.unprocessableEntity)
}

/**
 * The refusal page for a person who is registered already, whom the user chose
 * from the people found: there is nothing to correct on a form, and what was
 * found is forgotten, so the page links to find someone else, or to the list.
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {string} name - the person's name
 */
export function alreadyRegisteredPage(h, name) {
  const heading = `${name} is already registered`

  return h
    .view('admin/people/refusal', {
      pageTitle: heading,
      heading,
      explanation:
        'You do not need to register them again. They can already be chosen as a data owner, data steward, creator or reviewer.',
      links: [
        { text: 'Find another person', href: findAddress },
        { text: 'Go to people', href: peopleAddress }
      ]
    })
    .code(statusCodes.conflict)
}
