import { config } from '#/config/config.js'

const sessionConfig = config.get('session')

export function absoluteTimeLeftMs(signedInAt, now = Date.now()) {
  const signedInMs =
    typeof signedInAt === 'string' ? Date.parse(signedInAt) : Number.NaN
  if (Number.isNaN(signedInMs)) {
    return 0
  }

  const timeLeftMs = signedInMs + sessionConfig.absoluteTtl - now
  return Math.min(Math.max(timeLeftMs, 0), sessionConfig.absoluteTtl)
}

export function sessionCacheTtlMs(absoluteTimeLeft) {
  return Math.min(sessionConfig.cache.ttl, absoluteTimeLeft)
}
