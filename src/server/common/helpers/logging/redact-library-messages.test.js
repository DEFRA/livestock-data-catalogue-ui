import { readFileSync } from 'node:fs'
import path from 'node:path'
import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { redactLibraryMessages } from './redact-library-messages.js'

const libraryFolder = path.join(
  config.get('root'),
  'node_modules/@defra/hapi-auth-oidc/src'
)

function readLibraryFile(file) {
  return readFileSync(path.join(libraryFolder, file), 'utf8')
}

/** What pino passes to the hook, and what the hook passes on */
function run(...args) {
  const method = vi.fn()
  redactLibraryMessages.call({}, args, method, 30)

  expect(method).toHaveBeenCalledTimes(1)
  return method.mock.calls[0]
}

describe('#redactLibraryMessages', () => {
  describe('The exact messages the installed @defra/hapi-auth-oidc logs', () => {
    // If a library update changes its wording, these fail, and the hook must
    // be looked at again before the new messages reach the logs
    // The library's source has template placeholders: a dollar sign and a brace
    const open = ['$', '{'].join('')

    test.each([
      ['oidc/refresh.js', `Token for user ${open}decoded?.name} expiring`],
      ['plugins/hapi-auth-oidc.js', `Post login failed${open}details ?`],
      [
        'plugins/hapi-auth-oidc.js',
        `PreLogin Federated login failed${open}details ?`
      ],
      ['oidc/refresh.js', 'logger?.warn?.(e, e.message)'],
      [
        'providers/web-identity.js',
        `[Web Identity] refresh failed. Error: ${open}err.message}`
      ],
      [
        'providers/web-identity.js',
        `[Web Identity] token validation error: ${open}err.message}`
      ]
    ])('%s still logs %s', (file, text) => {
      expect(readLibraryFile(file)).toContain(text)
    })
  })

  describe('The token refresh message', () => {
    test('loses the name of the user', () => {
      const [message] = run(
        'Token for user Fake Person Name expiring, attempting to refresh'
      )

      expect(message).toBe('Token expiring, attempting to refresh')
    })

    test('loses a name with odd characters, and one that spans lines', () => {
      const [message] = run(
        "Token for user Fake O'Name-Smith\nSecond Line expiring, attempting to refresh"
      )

      expect(message).toBe('Token expiring, attempting to refresh')
    })

    test('loses an undefined name too', () => {
      const [message] = run(
        'Token for user undefined expiring, attempting to refresh'
      )

      expect(message).toBe('Token expiring, attempting to refresh')
    })

    test('keeps the data logged with it', () => {
      const data = { event: { reference: 'fake-reference' } }

      const [first, message] = run(
        data,
        'Token for user Fake Person Name expiring, attempting to refresh'
      )

      expect(first).toBe(data)
      expect(message).toBe('Token expiring, attempting to refresh')
    })
  })

  describe.each([
    [
      'Post login failed',
      'Post login failed: the sign-in response was not accepted'
    ],
    [
      'PreLogin Federated login failed',
      'PreLogin Federated login failed: the sign-in request could not be started'
    ]
  ])('The %s message', (prefix, fixedMessage) => {
    test.each([
      [
        'Entra ID error details',
        `${prefix}: invalid_grant - AADSTS70008: fake detail, Trace ID: fake-trace`
      ],
      [
        'details on several lines',
        `${prefix}: first line\nsecond line fake-name`
      ],
      ['a status', `${prefix}: HTTP 400`],
      ['no details', prefix]
    ])('is replaced by a fixed reason, with %s', (_scenario, message) => {
      const error = Object.assign(new Error('fake-secret-detail'), {
        error: 'invalid_grant'
      })

      const args = run(error, message)

      expect(args[0]).toBe(error)
      expect(args[1]).toBe(fixedMessage)
    })

    test('drops everything that follows the failure, whatever it is', () => {
      const [message] = run(`${prefix}: fake-secret-detail`)

      expect(message).toBe(fixedMessage)
      expect(message).not.toContain('fake-secret-detail')
    })
  })

  describe('The web identity messages', () => {
    test.each([
      [
        '[Web Identity] refresh failed. Error: fake-secret-detail',
        '[Web Identity] refresh failed'
      ],
      [
        '[Web Identity] token validation error: fake-secret-detail',
        '[Web Identity] token validation error'
      ]
    ])('%s loses the error text', (message, expected) => {
      const [first, safeMessage] = run(
        { event: {}, err: new Error('x') },
        message
      )

      expect(first).toEqual({ event: {}, err: expect.any(Error) })
      expect(safeMessage).toBe(expected)
    })
  })

  describe('A message that is the error message itself', () => {
    test('is replaced, as the token refresh failure is logged with logger.warn(e, e.message)', () => {
      const error = new Error('AADSTS70008: fake-secret-detail')

      const [first, message] = run(error, error.message)

      expect(first).toBe(error)
      expect(message).toBe('An error was logged without its message')
    })

    test('is replaced when the error is in an err property', () => {
      const error = new Error('fake-secret-detail')

      const [, message] = run({ err: error }, 'fake-secret-detail')

      expect(message).toBe('An error was logged without its message')
    })

    test('is replaced when only an error is logged, because pino would use its message', () => {
      const error = new Error('fake-secret-detail')

      const args = run(error)

      expect(args[0]).toBe(error)
      expect(args[1]).toBe('An error was logged without its message')
    })
  })

  describe('Other messages', () => {
    test.each([
      ['a plain message', 'Server started successfully'],
      [
        'a message that only mentions the words',
        'Checked whether Post login failed earlier'
      ],
      [
        'a message with a name in the middle',
        'User Token for user fake expiring, attempting to refresh'
      ]
    ])('are not changed: %s', (_scenario, message) => {
      expect(run(message)).toEqual([message])
    })

    test('are not changed when they follow a data object', () => {
      const data = { req: { id: 'fake-id' } }

      expect(run(data, 'A message')).toEqual([data, 'A message'])
    })

    test('are passed on with their other arguments', () => {
      expect(run({ a: 1 }, 'A message with %s', 'an argument')).toEqual([
        { a: 1 },
        'A message with %s',
        'an argument'
      ])
    })

    test('are not changed when the first argument is an error that does not match the message', () => {
      const error = new Error('fake-secret-detail')

      expect(run(error, 'A fixed message')).toEqual([error, 'A fixed message'])
    })

    test('are not changed when there is no message and no error', () => {
      const data = { a: 1 }

      expect(run(data)).toEqual([data])
    })

    test('are called with the logger as this, so pino keeps working', () => {
      const method = vi.fn()
      const logger = {}

      redactLibraryMessages.call(logger, ['A message'], method, 30)

      expect(method.mock.contexts[0]).toBe(logger)
    })
  })
})
