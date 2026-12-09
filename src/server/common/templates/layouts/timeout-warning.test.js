import * as cheerio from 'cheerio'

import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import { catalogueHandlers } from '#/test-helpers/catalogue-stubs.js'
import { signedInAs } from '#/test-helpers/browser.js'

const signedIn = signedInAs()
const fakeSecretDetail = 'fake-secret-detail'

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}

describe('The timeout warning on a page (WCAG 2.2.1, UI-PAGES.md section 7.1)', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    server.route({
      method: 'GET',
      path: '/test-failure',
      handler() {
        throw new Error(fakeSecretDetail)
      }
    })
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    stubBackend(catalogueHandlers())
  })

  async function load(url, auth) {
    const response = await server.inject({ method: 'GET', url, auth })
    return { response, $: cheerio.load(response.payload) }
  }

  describe('For someone who is signed in', () => {
    test('has the warning, with the idle and warning times from the settings', async () => {
      const { $ } = await load('/', signedIn)
      const $dialog = $('dialog[data-module="app-timeout-warning"]')

      expect($dialog).toHaveLength(1)
      expect($dialog.attr('data-idle-seconds')).toBe(
        String(config.get('session.cookie.ttl') / 1000 - 60)
      )
      expect($dialog.attr('data-idle-seconds')).toBe('14340')
      expect($dialog.attr('data-warning-seconds')).toBe(
        String(config.get('session.warningSeconds'))
      )
      expect($dialog.attr('data-warning-seconds')).toBe('120')
      expect($dialog.attr('data-timed-out-url')).toBe('/auth/timed-out')
      expect($dialog.attr('data-signed-out-url')).toBe('/auth/signed-out')
    })

    test('has no warning when the session ends at the absolute limit before the idle time could, because staying signed in could not extend it', async () => {
      const nearTheEnd = {
        strategy: 'session',
        credentials: {
          ...signedIn.credentials,
          signedInAt: new Date(
            Date.now() - config.get('session.absoluteTtl') + 60 * 60 * 1000
          ).toISOString()
        }
      }

      const { $, response } = await load('/', nearTheEnd)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('dialog')).toHaveLength(0)
    })

    test('has the warning when the session was started long enough ago to have more than the idle time left', async () => {
      const longEnough = {
        strategy: 'session',
        credentials: {
          ...signedIn.credentials,
          signedInAt: new Date().toISOString()
        }
      }

      const { $ } = await load('/', longEnough)

      expect($('dialog[data-module="app-timeout-warning"]')).toHaveLength(1)
    })

    test('uses the times the settings give when they are changed', async () => {
      config.set('session.warningSeconds', 90)
      try {
        const { $ } = await load('/', signedIn)

        expect($('dialog').attr('data-warning-seconds')).toBe('90')
        expect(
          normalise($('dialog .app-timeout-warning__countdown').text())
        ).toBe('90 seconds')
      } finally {
        config.set('session.warningSeconds', 120)
      }
    })

    test('is a closed dialog, so without JavaScript nothing is shown and every page works as before', async () => {
      const { $, response } = await load('/', signedIn)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('dialog').attr('open')).toBeUndefined()
      expect($('main h1')).toHaveLength(1)
      expect($('dialog').closest('main')).toHaveLength(0)
    })

    test('says "For your security, we will sign you out in 2 minutes.", with a heading, and has no script or style of its own', async () => {
      const { $ } = await load('/', signedIn)
      const $dialog = $('dialog')

      expect(normalise($dialog.find('h2').text())).toBe(
        'You are about to be signed out'
      )
      expect(normalise($dialog.find('p.govuk-body').text())).toBe(
        'For your security, we will sign you out in 2 minutes.'
      )
      expect($dialog.find('script')).toHaveLength(0)
      expect($dialog.find('[style]')).toHaveLength(0)
      expect($dialog.find('[onclick], [onsubmit], [onkeydown]')).toHaveLength(0)
      expect($dialog.attr('aria-labelledby')).toBe(
        $dialog.find('h2').attr('id')
      )
    })

    test('keeps the changing time from screen readers, and has a polite status for them', async () => {
      const { $ } = await load('/', signedIn)
      const $dialog = $('dialog')

      expect(
        $dialog
          .find('.app-timeout-warning__countdown')
          .closest('p')
          .attr('aria-hidden')
      ).toBe('true')
      expect($dialog.find('[role="status"]')).toHaveLength(1)
      expect($dialog.find('[aria-live]')).toHaveLength(0)
      expect($dialog.attr('aria-describedby')).toBe(
        $dialog.find('[role="status"]').attr('id')
      )
    })

    test('has "Stay signed in" and "Sign out" in a POST form that carries the CSRF token', async () => {
      const { $, response } = await load('/', signedIn)
      const $form = $('dialog form')
      const crumbCookie = [response.headers['set-cookie']]
        .flat()
        .find((cookie) => cookie?.startsWith('crumb='))
        .split(';')[0]
        .slice('crumb='.length)

      expect($form).toHaveLength(1)
      expect($form.attr('method')).toBe('post')
      expect($form.attr('action')).toBe('/auth/stay-signed-in')
      expect($form.find('input[name="crumb"]').attr('type')).toBe('hidden')
      expect($form.find('input[name="crumb"]').attr('value')).toBe(crumbCookie)

      const $buttons = $form.find('button.govuk-button')
      expect($buttons).toHaveLength(2)
      expect(normalise($buttons.eq(0).text())).toBe('Stay signed in')
      expect($buttons.eq(0).attr('formaction')).toBeUndefined()
      expect(normalise($buttons.eq(1).text())).toBe('Sign out')
      expect($buttons.eq(1).hasClass('govuk-button--secondary')).toBe(true)
      expect($buttons.eq(1).attr('formaction')).toBe('/auth/sign-out')
      expect($buttons.eq(1).attr('type')).toBe('submit')
    })

    test('has the error message hidden, as an alert, for when staying signed in fails', async () => {
      const { $ } = await load('/', signedIn)
      const $error = $('dialog .govuk-error-message')

      expect($error).toHaveLength(1)
      expect($error.attr('hidden')).toBeDefined()
      expect($error.attr('role')).toBe('alert')
      expect(normalise($error.text())).toBe(
        'Error: We could not keep you signed in. Try again, or sign out.'
      )
    })

    test('is on the page of a failure too, with the CSRF token, so the buttons still work', async () => {
      const { $, response } = await load('/test-failure', signedIn)

      expect(response.statusCode).toBe(statusCodes.internalServerError)
      expect($('dialog')).toHaveLength(1)
      expect($('dialog input[name="crumb"]').attr('value')).toBeTruthy()
      expect(response.payload).not.toContain(fakeSecretDetail)
    })

    test('has no problems axe can find on the page, or when the dialog is open', async () => {
      const { response } = await load('/', signedIn)

      await expectNoAccessibilityViolations(response.payload)
      await expectNoAccessibilityViolations(
        response.payload.replace('<dialog ', '<dialog open ')
      )
    })

    test('has the script that starts it, loaded as a file, so the content security policy needs no inline script for it', async () => {
      const { $, response } = await load('/', signedIn)

      expect($('script[type="module"][src$="application.js"]')).toHaveLength(1)
      expect(response.headers['content-security-policy']).not.toContain(
        "'unsafe-inline'"
      )
    })
  })

  describe('For someone who is not signed in', () => {
    test.each([
      '/auth/signed-out',
      '/auth/timed-out',
      '/cookies',
      '/privacy',
      '/accessibility-statement',
      '/report-a-problem',
      '/no-such-page'
    ])('has no warning on %s', async (url) => {
      const { $ } = await load(url)

      expect($('dialog')).toHaveLength(0)
      expect($('[data-module="app-timeout-warning"]')).toHaveLength(0)
    })
  })
})
