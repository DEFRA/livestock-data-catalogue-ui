import { config } from '#/config/config.js'

const sessionConfig = config.get('session')

/**
 * How long is left before a session reaches its absolute end, which is
 * SESSION_ABSOLUTE_TTL after the user signed in. Fails closed: a session with
 * no usable sign-in time has no time left, and a sign-in time in the future
 * never gives more than the whole limit.
 * @param {unknown} signedInAt - when the user signed in (ISO 8601)
 * @param {number} [now] - the time now, in milliseconds
 * @returns {number} milliseconds left, 0 when the session has ended
 */
export function absoluteTimeLeftMs(signedInAt, now = Date.now()) {
  const signedInMs =
    typeof signedInAt === 'string' ? Date.parse(signedInAt) : Number.NaN
  if (Number.isNaN(signedInMs)) {
    return 0
  }

  const timeLeftMs = signedInMs + sessionConfig.absoluteTtl - now
  return Math.min(Math.max(timeLeftMs, 0), sessionConfig.absoluteTtl)
}

/**
 * How long Redis keeps a session after it is written: the idle limit, or the
 * time left before the absolute end if that is shorter, so Redis never keeps
 * a session past its end.
 * @param {number} absoluteTimeLeft - from absoluteTimeLeftMs, above 0
 * @returns {number} milliseconds
 */
export function sessionCacheTtlMs(absoluteTimeLeft) {
  return Math.min(sessionConfig.cache.ttl, absoluteTimeLeft)
}
