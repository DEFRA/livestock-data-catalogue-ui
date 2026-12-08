import { randomUUID } from 'node:crypto'

import { errorCode } from './error-code.js'

const stateIdKey = 'signInStateId'

/**
 * Keeps the page the user asked for while they sign in at Entra ID. Anyone can
 * start sign in without an account, so it goes in its own cache segment that
 * expires after SIGN_IN_STATE_TTL (10 minutes), not with the 4 hours the
 * session store uses. The session store (yar) holds only a random reference to
 * it. If it can't be kept, sign in goes on and the user returns to the home page.
 * @param {import('@hapi/hapi').Request} request
 * @param {string} returnPath - a path on this service
 */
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

/**
 * Reads the page the user asked for, once. The state is deleted as it is read,
 * so it can't be used again. Returns undefined when it has expired, was never
 * kept or can't be read; the caller checks the path is safe.
 * @param {import('@hapi/hapi').Request} request
 * @returns {Promise<string|undefined>}
 */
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
