import { Writable } from 'node:stream'
import { vi } from 'vitest'
import hapi from '@hapi/hapi'
import Boom from '@hapi/boom'
import * as cheerio from 'cheerio'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { errorPages } from './error-pages.js'
import { requestLogger } from './request-logger.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'

const notFoundTitle = 'Page not found'
const problemTitle = 'Sorry, there is a problem with the service'
const fakeSecretDetail = 'fake-secret-detail at /fake/path/handler.js:12:34'
const tooManyRequests = 429
const serviceUnavailable = 503

const signedIn = {
  strategy: 'session',
  credentials: {
    id: '11111111-1111-1111-1111-111111111111',
    displayName: 'Test User',
    accessToken: 'fake-access-token'
  }
}

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}

describe('Error pages', () => {
  beforeEach(() => {
    stubBackend()
  })

  let server
  let loggers

  beforeAll(async () => {
    server = await createServer()
    loggers = []

    // Routes that fail in the ways a real route can, with details that must
    // never reach a page
    function failWith(path, createError) {
      server.route({
        method: 'GET',
        path,
        options: { auth: false },
        handler(request) {
          const logger = request.logger
          vi.spyOn(logger, 'error')
          vi.spyOn(logger, 'warn')
          loggers.push(logger)
          throw createError()
        }
      })
    }

    failWith('/test-unexpected-error', () => new Error(fakeSecretDetail))
    failWith('/test-bad-request', () => Boom.badRequest(fakeSecretDetail))
    failWith('/test-forbidden', () => Boom.forbidden(fakeSecretDetail))
    failWith('/test-unauthorised', () => Boom.unauthorized(fakeSecretDetail))
    failWith('/test-too-many-requests', () =>
      Boom.tooManyRequests(fakeSecretDetail)
    )
    failWith('/test-service-unavailable', () =>
      Boom.serverUnavailable(fakeSecretDetail)
    )
    failWith('/test-not-found', () => Boom.notFound(fakeSecretDetail))
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    loggers.length = 0
  })

  async function load(url, auth) {
    const response = await server.inject({ method: 'GET', url, auth })
    return { response, $: cheerio.load(response.payload) }
  }

  describe('Page not found', () => {
    test.each([
      ['an address that does not exist', '/no-such-page'],
      ['an address two levels deep', '/no-such/page/at-all'],
      ['a route that fails with a not found error', '/test-not-found']
    ])('is shown, with status 404, for %s', async (_scenario, url) => {
      const { response, $ } = await load(url)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('head > title').text())).toBe(
        `${notFoundTitle} – Livestock Data Catalogue`
      )
      expect($('h1')).toHaveLength(1)
      expect($('h1').hasClass('govuk-heading-l')).toBe(true)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
    })

    test('uses the GOV.UK wording, in three paragraphs', async () => {
      const { $ } = await load('/no-such-page')

      expect(
        $('main p.govuk-body')
          .map((_index, paragraph) => normalise($(paragraph).text()))
          .get()
      ).toEqual([
        'If you typed the web address, check it is correct.',
        'If you pasted the web address, check you copied the entire address.',
        'If the web address is correct or you selected a link or button, report a problem with this service.'
      ])
    })

    test('links to Report a problem, and has no breadcrumbs', async () => {
      const { $ } = await load('/no-such-page')

      expect($('main a.govuk-link').attr('href')).toBe('/report-a-problem')
      expect($('main a.govuk-link')).toHaveLength(1)
      expect($('.govuk-breadcrumbs')).toHaveLength(0)
    })

    test('does not use the status number as the heading, or show details', async () => {
      const { $, response } = await load('/test-not-found')
      const content = normalise($('main').text())

      expect(normalise($('h1').text())).not.toMatch(/\d/)
      expect(content).not.toMatch(/404/)
      expect(response.payload).not.toContain(fakeSecretDetail)
      expect(response.payload).not.toContain('fake-secret-detail')
    })

    test('does not log an error, because an address that does not exist is not a fault', async () => {
      await load('/test-not-found')

      expect(loggers[0].error).not.toHaveBeenCalled()
      expect(loggers[0].warn).not.toHaveBeenCalled()
    })

    test('is the same for someone who is signed in, who still sees the Sign out link', async () => {
      const { response, $ } = await load('/no-such-page', signedIn)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
    })

    test.each([
      ['someone who is not signed in', undefined],
      ['someone who is signed in', signedIn]
    ])('has no problems axe can find for %s', async (_who, auth) => {
      const { response } = await load('/no-such-page', auth)

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Sorry, there is a problem with the service', () => {
    test('is shown, with status 500, when something unexpected goes wrong', async () => {
      const { response, $ } = await load('/test-unexpected-error')

      expect(response.statusCode).toBe(statusCodes.internalServerError)
      expect(normalise($('head > title').text())).toBe(
        `${problemTitle} – Livestock Data Catalogue`
      )
      expect($('h1')).toHaveLength(1)
      expect($('h1').hasClass('govuk-heading-l')).toBe(true)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('says to try again later, and links to Report a problem', async () => {
      const { $ } = await load('/test-unexpected-error')

      expect(
        $('main p.govuk-body')
          .map((_index, paragraph) => normalise($(paragraph).text()))
          .get()
      ).toEqual([
        'Try again later.',
        'If the problem continues, report a problem with this service.'
      ])
      expect($('main a.govuk-link').attr('href')).toBe('/report-a-problem')
      expect($('main a.govuk-link')).toHaveLength(1)
    })

    test.each([
      ['a bad request', '/test-bad-request', statusCodes.badRequest],
      ['a refused request', '/test-forbidden', statusCodes.forbidden],
      [
        'an unauthorised request',
        '/test-unauthorised',
        statusCodes.unauthorized
      ],
      ['too many requests', '/test-too-many-requests', tooManyRequests],
      [
        'a service that is unavailable',
        '/test-service-unavailable',
        serviceUnavailable
      ]
    ])(
      'is shown, keeping the status, for %s',
      async (_scenario, url, status) => {
        const { response, $ } = await load(url)

        expect(response.statusCode).toBe(status)
        expect(normalise($('h1').text())).toBe(problemTitle)
      }
    )

    test.each([
      ['an unexpected error', '/test-unexpected-error'],
      ['a bad request', '/test-bad-request'],
      ['a refused request', '/test-forbidden'],
      ['too many requests', '/test-too-many-requests']
    ])(
      'shows no details, stack trace or status number for %s',
      async (_scenario, url) => {
        const { response, $ } = await load(url)

        expect(normalise($('h1').text())).not.toMatch(/\d/)
        expect(response.payload).not.toContain('fake-secret-detail')
        expect(response.payload).not.toContain('/fake/path')
        expect(response.payload).not.toMatch(
          /\bat .*\(.*:\d+:\d+\)|node_modules|stack|Boom|\bError:/
        )
        expect(response.payload).not.toMatch(
          /Forbidden|Unauthori[sz]ed|Bad Request/
        )
      }
    )

    test('logs a fixed line with the status and a code, and the error without its message, for a server error', async () => {
      await load('/test-unexpected-error')

      expect(loggers[0].error).toHaveBeenCalledTimes(1)
      const [data, message] = loggers[0].error.mock.calls[0]
      expect(message).toBe('The service failed with status 500 (code: Error)')
      expect(message).not.toContain('fake-secret-detail')
      expect(data.err).toBeInstanceOf(Error)
    })

    describe('In the log', () => {
      const fakeToken = 'eyJfake.token.value'

      // The real logger, writing to memory, behind the real error pages
      async function logFor(createError) {
        const lines = []
        const stream = new Writable({
          write(chunk, _encoding, callback) {
            lines.push(chunk.toString())
            callback()
          }
        })
        const { transport: _transport, ...options } = requestLogger.options
        const loggingServer = hapi.server()
        await loggingServer.register({
          plugin: requestLogger.plugin,
          options: { ...options, enabled: true, level: 'info', stream }
        })
        await loggingServer.register(errorPages)
        loggingServer.route({
          method: 'GET',
          path: '/fails',
          handler() {
            throw createError()
          }
        })
        await loggingServer.register({
          plugin: {
            name: 'test-views',
            register(instance) {
              instance.decorate('toolkit', 'view', function view() {
                return this.response('page')
              })
            }
          }
        })
        await loggingServer.inject({ method: 'GET', url: '/fails' })
        await new Promise((resolve) => setTimeout(resolve, 20))
        await loggingServer.stop({ timeout: 0 })

        return lines.map((line) => JSON.parse(line))
      }

      test('a server error whose message holds a token never reaches the log', async () => {
        const entries = await logFor(() =>
          Object.assign(new Error(`Refused ${fakeToken} for Fake Person`), {
            error: 'invalid_grant'
          })
        )
        const output = JSON.stringify(entries)

        expect(output).not.toContain(fakeToken)
        expect(output).not.toContain('Fake Person')
        expect(output).not.toContain('Refused')
        expect(entries.map((entry) => entry.msg)).toContain(
          'The service failed with status 500 (code: invalid_grant)'
        )
        expect(entries.find((entry) => entry.err).err.stack).toMatch(/^\s+at /)
      })

      test('a refused request whose message holds a token never reaches the log', async () => {
        const entries = await logFor(() =>
          Boom.forbidden(`Refused ${fakeToken}`)
        )

        expect(JSON.stringify(entries)).not.toContain(fakeToken)
        expect(entries.map((entry) => entry.msg)).toContain(
          'The request was refused with status 403'
        )
      })
    })

    test('logs a warning with only the status, not the details, for a refused request', async () => {
      await load('/test-forbidden')

      expect(loggers[0].error).not.toHaveBeenCalled()
      expect(loggers[0].warn).toHaveBeenCalledTimes(1)
      expect(loggers[0].warn).toHaveBeenCalledWith(
        'The request was refused with status 403'
      )
    })

    test.each([
      ['someone who is not signed in', undefined],
      ['someone who is signed in', signedIn]
    ])('has no problems axe can find for %s', async (_who, auth) => {
      const { response } = await load('/test-unexpected-error', auth)

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Pages that are not errors', () => {
    test('are left alone', async () => {
      const { response, $ } = await load('/cookies')

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe('Cookies')
    })

    test('redirects are left alone', async () => {
      const { response } = await load('/')

      expect(response.statusCode).toBe(302)
    })
  })
})
