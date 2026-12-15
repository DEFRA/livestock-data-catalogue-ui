import { meResponse } from './catalogue-api.js'
import { catalogueHandlers } from './catalogue-stubs.js'

export function administratorHandlers(overrides = {}) {
  return catalogueHandlers({
    'GET /v1/me': () => meResponse(['Administrator']),
    ...overrides
  })
}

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

export function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}
