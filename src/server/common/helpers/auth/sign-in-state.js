import { randomUUID } from 'node:crypto'

import { errorCode } from './error-code.js'

const stateIdKey = 'signInStateId'

export async function keepReturnPath(request, returnPath) {
  const stateId = randomUUID()
  try {
    await request.server.signInStateCache.set(stateId, { returnPath })
    request.yar.set(stateIdKey, stateId)
  } catch (error) {
    request.logger.error(
      `Could not keep the page the user asked for (code: ${errorCode(error)})`
    )
  }
}

export async function takeReturnPath(request) {
  const stateId = request.yar.get(stateIdKey)
  if (!stateId) {
    return undefined
  }

  try {
    const state = await request.server.signInStateCache.get(stateId)
    await request.server.signInStateCache.drop(stateId)
    return state?.returnPath
  } catch (error) {
    request.logger.error(
      `Could not read the page the user asked for (code: ${errorCode(error)})`
    )
    return undefined
  }
}
