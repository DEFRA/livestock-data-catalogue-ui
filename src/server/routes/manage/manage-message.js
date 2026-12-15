const messageKey = 'manageMessage'
const draftAgainKey = 'manageDraftAgain'

export function rememberManageMessage(request, message) {
  request.yar.set(messageKey, message)
}

export function takeManageMessage(request) {
  const message = request.yar.get(messageKey, true)
  return typeof message === 'string' ? message : null
}

export function rememberDraftAgain(request, title) {
  request.yar.set(
    draftAgainKey,
    `${title} is a draft again. Catalogue users cannot see it until you publish it again.`
  )
}

export function takeDraftAgain(request) {
  const message = request.yar.get(draftAgainKey, true)
  return typeof message === 'string' ? message : null
}
