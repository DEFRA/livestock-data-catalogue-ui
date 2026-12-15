import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'

const problemTitle = 'Sorry, there is a problem with the service'

export function mayHaveSaved(error) {
  return error instanceof CatalogueApiError && error.mayHaveSaved
}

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
