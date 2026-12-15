import { statusCodes } from '#/server/common/constants/status-codes.js'
import { CatalogueApiError } from '#/server/common/helpers/catalogue-api/errors.js'
import { findAddress, peopleAddress } from './people-paths.js'

const directoryUnavailableCode = 'DIRECTORY_UNAVAILABLE'
const problemTitle = 'Sorry, there is a problem with the service'
const directoryUnavailableDetail =
  'We could not reach Microsoft Entra ID. Nobody has been registered. Try again later.'
const notInDirectoryTitle = 'We cannot find this person in Microsoft Entra ID'

export function isDirectoryUnavailable(error) {
  return (
    error instanceof CatalogueApiError &&
    error.hasCode(directoryUnavailableCode)
  )
}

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
