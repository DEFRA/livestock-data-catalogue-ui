import { meResponse } from './catalogue-api.js'
import { catalogueHandlers } from './catalogue-stubs.js'

/**
 * Helpers for the administration page tests.
 */

/**
 * The stubbed backend's answers for a signed-in catalogue administrator: they
 * are told so by GET /v1/me, and the lists and reference data are the
 * contract's examples, unless a test changes them.
 * @param {Record<string, (request: Request) => unknown>} [overrides]
 */
export function administratorHandlers(overrides = {}) {
  return catalogueHandlers({
    'GET /v1/me': () => meResponse(['Administrator']),
    ...overrides
  })
}

/**
 * Records what a server logs, at every level, so a test can check that nothing
 * private was written. Call before `server.initialize()`.
 * @param {import('@hapi/hapi').Server} server
 * @returns {{ entries: { level: string, args: unknown[] }[], text: () => string, clear: () => void }}
 */
export function captureLogs(server) {
  const entries = []
  server.ext('onRequest', (request, h) => {
    for (const level of ['trace', 'debug', 'info', 'warn', 'error']) {
      const original = request.logger[level].bind(request.logger)
      request.logger[level] = (...args) => {
        entries.push({ level, args })
        return original(...args)
      }
    }
    return h.continue
  })

  return {
    entries,
    text: () => JSON.stringify(entries),
    clear: () => {
      entries.length = 0
    }
  }
}

/**
 * The text of an element, with runs of white space made single.
 * @param {string} text
 */
export function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}
