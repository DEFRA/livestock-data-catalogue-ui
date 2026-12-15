import { statusCodes } from '#/server/common/constants/status-codes.js'

export function refusalPage(
  h,
  { heading, paragraphs, list = [], closing = [], links },
  statusCode = statusCodes.conflict
) {
  return h
    .view('manage/refusal', {
      pageTitle: heading,
      heading,
      paragraphs,
      list,
      closing,
      links
    })
    .code(statusCode)
}
