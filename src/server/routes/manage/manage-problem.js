import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'

/**
 * What a page that saves says when the call ended in a way that may still have
 * saved (UI-PAGES.md section 3.1): a save can finish after the UI stops
 * waiting, so the problem page says so, with a fixed sentence the page writes,
 * never what the API sent.
 */

const problemTitle = 'Sorry, there is a problem with the service'

/**
 * @param {unknown} error - what the client threw
 * @returns {boolean} whether a save may have finished although the UI got no
 * usable answer
 */
export function mayHaveSaved(error) {
  return error instanceof CatalogueApiError && error.mayHaveSaved
}

/**
 * The problem page, with what the user should check. The failure is logged
 * with its code only.
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {CatalogueApiError} error
 * @param {string} detail - for example "Your data asset may not have been
 * created. Check Your data assets before you try again."
 */
export function mayNotHaveSavedPage(request, h, error, detail) {
  request.logger.error(
    { err: error },
    `The catalogue API call failed on ${request.method.toUpperCase()} ${request.route.path} with code ${error.code}, and the change may have been saved`
  )

  const statusCode =
    error.kind === errorKinds.invalidResponse
      ? statusCodes.badGateway
      : statusCodes.serviceUnavailable

  return h
    .view('error/problem', { pageTitle: problemTitle, problemDetail: detail })
    .code(statusCode)
}
