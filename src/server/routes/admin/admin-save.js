import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import { logRecordSaved } from '#/server/common/helpers/logging/record-saved-event.js'
import { rememberMessage } from './admin-message.js'

export function finishSave(
  request,
  h,
  { message, address, dropCache, logged }
) {
  dropCache()
  if (logged) {
    logRecordSaved(request, logged)
  }
  rememberMessage(request, message)
  return redirectTo(h, address)
}
