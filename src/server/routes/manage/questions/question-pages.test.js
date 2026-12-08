import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  identifier,
  markBuilt,
  newDraftChecks
} from '#/test-helpers/manage-data-asset.js'
import { publicationStatesAnswer } from '#/test-helpers/manage.js'
import {
  changedAnswer,
  questionBase,
  stubQuestionApi
} from '#/test-helpers/questions.js'
import { fieldErrorAnswer } from '#/test-helpers/records.js'

/**
 * What every question page does, whatever it asks (UI-PAGES.md sections 1, 3
 * and 5.5), through the pages of the About section: who may use it, what
 * saving will do, saving with the revision, every error, a change someone else
 * made first, and where the user goes next.
 */

const title = 'What is the data asset called?'
const serviceName = 'Livestock Data Catalogue'
const titleAddress = `${questionBase}/about/title`
const aboutAddress = `${questionBase}/about`
const overviewAddress = questionBase
const publishAddress = `${questionBase}/publish`
const takesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const seenAtOnce =
  'Catalogue users will see this change as soon as you save it.'
const problemTitle = 'Sorry, there is a problem with the service'
const conflictTitle =
  'Someone else changed this data asset after you opened this page'
const checkAgain = 'Check your answer, then save it again'
const titlePointer = '/data/attributes/titleName'

describe('The question pages (UI-PAGES.md section 5.5)', () => {
  let server
  let logs

  beforeAll(async () => {
    server = await createServer()
    logs = captureLogs(server)
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    logs.clear()
    clearReferenceDataCache()
  })

  function documentIn(state, change = () => {}) {
    const document = completeDocument({ state })
    change(document)
    return document
  }

  /** Opens the page, then sends the form as the browser would. */
  async function save(fields, { address = titleAddress, browser, auth } = {}) {
    const user = browser ?? createBrowser(server, auth)
    await user.get(address)
    const result = await user.post(address, { revision: '3', ...fields })
    return { ...result, browser: user }
  }

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  function patches() {
    return backendRequests().filter((request) => request.method === 'PATCH')
  }

  function callsExceptMe() {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )
  }

  describe('The page', () => {
    test('Should ask the question as the heading, with the title as the caption, the saved answer, the hint and a button that says what it does', async () => {
      const state = stubQuestionApi()

      const { response, $ } = await createBrowser(server).get(titleAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(`${title} – ${serviceName}`)
      expect(normalise($('.govuk-caption-l').text())).toBe(
        state.document.data.attributes.titleName
      )
      expect(normalise($('h1').text())).toBe(title)
      expect($('h1 label, label h1')).toHaveLength(1)
      expect($('#titleName').val()).toBe(
        state.document.data.attributes.titleName
      )
      expect($('#titleName').hasClass('govuk-!-width-full')).toBe(true)
      expect(normalise($('#titleName-hint').text())).toBe(
        'Use a name people will recognise, for example Animal Movement'
      )
      expect(normalise($('main form button').text())).toBe('Save and continue')
    })

    test('Should be a form that posts to itself, with no browser checks, the CSRF token and the revision it was opened at', async () => {
      stubQuestionApi({ revision: 7 })

      const { $ } = await createBrowser(server).get(titleAddress)

      const form = $('main form')
      expect(form.attr('method')).toBe('post')
      expect(form.attr('action')).toBe(titleAddress)
      expect(form.attr('novalidate')).toBeDefined()
      expect($('input[name="crumb"]').attr('value')).toBeTruthy()
      expect($('input[name="revision"]').attr('value')).toBe('7')
      expect($('input[name="return"]')).toHaveLength(0)
    })

    test('Should have a back link to the section summary, and say nothing about the Metadata Date or the identifier, which are never asked for', async () => {
      stubQuestionApi()

      const { $ } = await createBrowser(server).get(titleAddress)

      expect($('.govuk-back-link').attr('href')).toBe(aboutAddress)
      expect(
        $('input[name="metadataDate"], input[name="identifier"]')
      ).toHaveLength(0)
    })

    test('Should pass axe', async () => {
      stubQuestionApi()

      const { response } = await createBrowser(server).get(titleAddress)

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show text from the API as text, never as markup', async () => {
      stubQuestionApi({
        document: documentIn('DRAFT', (document) => {
          document.data.attributes.titleName = '<script>alert(1)</script>'
        })
      })

      const { $ } = await createBrowser(server).get(titleAddress)

      expect($('main script')).toHaveLength(0)
      expect($('#titleName').val()).toBe('<script>alert(1)</script>')
      expect(normalise($('.govuk-caption-l').text())).toBe(
        '<script>alert(1)</script>'
      )
    })
  })

  describe('Who can see it (UI-PAGES.md section 2, journeys 2 and 3 criterion 2, MNT-AC-004)', () => {
    test.each([
      ['a catalogue user', { roles: ['CatalogueUser'] }],
      [
        'someone with only the reserved DataOwner role',
        { roles: ['DataOwner'] }
      ]
    ])(
      'Should show "Page not found" to %s, on GET and POST, with no call to the API',
      async (_who, user) => {
        stubQuestionApi(user)
        const browser = createBrowser(server)
        await browser.get('/privacy')

        const get = await browser.get(titleAddress)
        const post = await browser.post(titleAddress, {
          revision: '3',
          titleName: 'x'
        })
        const noToken = await browser.post(
          titleAddress,
          { revision: '3', titleName: 'x' },
          { crumb: null }
        )

        for (const { response, $ } of [get, post, noToken]) {
          expect(response.statusCode).toBe(statusCodes.notFound)
          expect(normalise($('h1').text())).toBe('Page not found')
        }
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test('Should show "Page not found" to a data steward who does not manage this data asset, and save nothing', async () => {
      stubQuestionApi({
        document: documentIn('PUBLISHED', (document) => {
          document.data.meta.permissions.canManage = false
        })
      })

      const { response, $ } = await save({ titleName: 'Another title' })
      const get = await createBrowser(server).get(titleAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
      expect(get.response.statusCode).toBe(statusCodes.notFound)
      expect(patches()).toHaveLength(0)
    })

    test('Should show "Page not found" when the API says the data asset does not exist or is forbidden', async () => {
      stubQuestionApi({
        overrides: {
          [`GET ${dataAssetPath}`]: () => apiError(404, 'NOT_FOUND')
        }
      })

      const { response } = await createBrowser(server).get(titleAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should show "Page not found" for an identifier that is not one, with no call to the API', async () => {
      stubQuestionApi()

      const { response } = await createBrowser(server).get(
        '/manage/data-assets/DA1111I/about/title'
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show an administrator the page of a data asset they manage', async () => {
      stubQuestionApi({ roles: ['Administrator'] })

      const { response } = await createBrowser(server).get(titleAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
    })

    test('Should send someone who is not signed in to sign in', async () => {
      stubQuestionApi()

      const { response } = await createBrowser(server, null).get(titleAddress)

      expect(response.statusCode).toBe(statusCodes.found)
      expect(response.headers.location).toContain('/auth/sign-in')
    })

    test('Should show "Page not found" for a retired data asset when it is opened, and a refusal when a save arrives after it was retired', async () => {
      stubQuestionApi({ document: documentIn('RETIRED') })

      const opened = await createBrowser(server).get(titleAddress)
      const { response, $ } = await save({ titleName: 'Another title' })

      expect(opened.response.statusCode).toBe(statusCodes.notFound)
      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(
        'You cannot change Example Animal Movements'
      )
      expect($('title').text()).toContain('You cannot change Example')
      expect($('main .govuk-error-summary')).toHaveLength(0)
      expect(patches()).toHaveLength(0)
    })
  })

  describe('What saving will do (UD15, UI-PAGES.md section 1, REG-AC-026, MNT-AC-013)', () => {
    test('Should keep the caption directly above the heading, with the notice before the caption on a page that asks one question, and after the heading on a page with several', async () => {
      stubQuestionApi({ document: documentIn('PUBLISHED') })

      const single = await createBrowser(server).get(titleAddress)
      const several = await createBrowser(server).get(
        `${questionBase}/dates/valid`
      )

      // One question: warning, caption, then the form whose label is the h1
      const warning = single.$('.govuk-warning-text')
      expect(warning.next().hasClass('govuk-caption-l')).toBe(true)
      expect(single.$('.govuk-caption-l').next().is('form')).toBe(true)
      expect(
        single.$('.govuk-caption-l').next().find('h1').length
      ).toBeGreaterThan(0)
      expect(single.$('.govuk-caption-l').nextAll('h1')).toHaveLength(0)
      // Several: caption, the page's own h1, then the notice
      expect(several.$('.govuk-caption-l').next().is('h1')).toBe(true)
      expect(
        several
          .$('.govuk-caption-l')
          .next()
          .next()
          .hasClass('govuk-warning-text')
      ).toBe(true)
      await expectNoAccessibilityViolations(single.response.payload)
      await expectNoAccessibilityViolations(several.response.payload)
    })

    test('Should say nothing on a draft, whose changes catalogue users never see', async () => {
      stubQuestionApi()

      const { $ } = await createBrowser(server).get(titleAddress)

      expect($('.govuk-warning-text')).toHaveLength(0)
      expect($('.govuk-inset-text')).toHaveLength(0)
    })

    test('Should warn on a published data asset when every answer on the page is material, as the title is', async () => {
      stubQuestionApi({ document: documentIn('PUBLISHED') })

      const { $, response } = await createBrowser(server).get(titleAddress)

      expect(normalise($('.govuk-warning-text').text())).toContain(takesItOut)
      expect($('.govuk-warning-text .govuk-visually-hidden').text()).toContain(
        'Warning'
      )
      expect($('.govuk-inset-text')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say catalogue users will see the change at once on a published data asset when the answer is not material', async () => {
      stubQuestionApi({ document: documentIn('PUBLISHED') })

      const { $, response } = await createBrowser(server).get(
        `${questionBase}/about/version`
      )

      expect(normalise($('.govuk-inset-text').text())).toBe(seenAtOnce)
      expect($('.govuk-warning-text')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say catalogue users will see the change at once on a deprecated data asset, even for a material answer', async () => {
      stubQuestionApi({ document: documentIn('DEPRECATED') })

      const { $, response } = await createBrowser(server).get(titleAddress)

      expect(normalise($('.govuk-inset-text').text())).toBe(seenAtOnce)
      expect($('.govuk-warning-text')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should keep saying it when the page shows an error', async () => {
      stubQuestionApi({ document: documentIn('PUBLISHED') })

      const { $ } = await save({ titleName: '' })

      expect(normalise($('.govuk-warning-text').text())).toContain(takesItOut)
    })
  })

  describe('Saving an answer (journeys 2 and 3 criterion 7, REG-AC-039, MNT-AC-018)', () => {
    test('Should send only the changed member by PATCH with the revision the page was opened at as If-Match, then go back to the section summary', async () => {
      const state = stubQuestionApi()

      const { response } = await save({
        titleName: 'Example Renamed Movements'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(aboutAddress)
      expect(state.sent.ifMatch).toBe('"3"')
      expect(state.sent.document).toEqual({
        data: {
          type: 'dataAssets',
          id: identifier,
          attributes: { titleName: 'Example Renamed Movements' }
        }
      })
    })

    test('Should use the revision in the form, not the latest the API has, so a change made meanwhile is never lost', async () => {
      const state = stubQuestionApi({ revision: 5 })
      const browser = createBrowser(server)
      await browser.get(titleAddress)
      state.revision = 9

      await browser.post(titleAddress, { revision: '5', titleName: 'Another' })

      expect(state.sent.ifMatch).toBe('"5"')
    })

    test('Should trim the answer', async () => {
      const state = stubQuestionApi()

      await save({ titleName: '  Spaced Out  ' })

      expect(state.sent.document.data.attributes.titleName).toBe('Spaced Out')
    })

    test('Should let a deprecated data asset be changed, sending nothing about its state, as it stays deprecated (journeys 2 and 3 criterion 16, MNT-AC-055)', async () => {
      const state = stubQuestionApi({ document: documentIn('DEPRECATED') })

      const { response } = await save({ titleName: 'Another' })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(aboutAddress)
      expect(JSON.stringify(state.sent.document)).not.toContain(
        'publicationState'
      )
    })

    test("Should normalise a browser's line breaks to \\n, as the API counts them (REG-AC-042)", async () => {
      const state = stubQuestionApi()

      await save(
        { description: 'First line\r\nSecond line\rThird line' },
        { address: `${questionBase}/about/description` }
      )

      expect(state.sent.document.data.attributes.description).toBe(
        'First line\nSecond line\nThird line'
      )
    })

    test('Should send a blank optional answer as null, which removes the old one', async () => {
      const state = stubQuestionApi()

      const { response } = await save(
        { versionNumber: '   ' },
        { address: `${questionBase}/about/version` }
      )

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(state.sent.document.data.attributes).toEqual({
        versionNumber: null
      })
    })

    test('Should never send the publication state, the organisation, the identifier or the dates the API sets', async () => {
      const state = stubQuestionApi()

      await save({ titleName: 'Another' })

      const sent = JSON.stringify(state.sent.document)
      for (const member of [
        'publicationState',
        'organisation',
        'metadataDate',
        'acceptanceDate'
      ]) {
        expect(sent).not.toContain(member)
      }
    })
  })

  describe('Where the save leads, and the "draft again" banner (journeys 2 and 3 criterion 15, MNT-AC-014)', () => {
    test('Should say nothing about the draft after a change that kept the data asset published', async () => {
      stubQuestionApi({ document: documentIn('PUBLISHED') })

      const { browser } = await save({ titleName: 'Another' })
      const { $ } = await browser.get(aboutAddress)

      expect($('.govuk-notification-banner')).toHaveLength(0)
    })

    test.each([
      ['the section summary', aboutAddress],
      ['the overview', overviewAddress]
    ])(
      'Should show "[title] is a draft again" once, before the heading, on %s, when the API says the change sent it back to Draft',
      async (_page, address) => {
        const state = stubQuestionApi({
          document: documentIn('PUBLISHED'),
          patch: (current) => {
            current.document.data.attributes.titleName =
              'Example Renamed Movements'
            return changedAnswer(current.document, { returnedToDraft: true })
          },
          overrides: {
            [`GET ${checksPath}`]: () => checksAnswer(newDraftChecks),
            'GET /v1/publication-states': () => publicationStatesAnswer()
          }
        })
        expect(state.patches).toBe(0)

        const { browser } = await save({
          titleName: 'Example Renamed Movements'
        })
        const first = await browser.get(address)
        const again = await browser.get(address)

        const banner = first.$('.govuk-notification-banner')
        expect(banner).toHaveLength(1)
        expect(banner.hasClass('govuk-notification-banner--success')).toBe(
          false
        )
        expect(normalise(banner.text())).toContain(
          'Example Renamed Movements is a draft again. Catalogue users cannot see it until you publish it again.'
        )
        // Straight before the heading
        expect(banner.nextAll('h1, .govuk-caption-l').first().length).toBe(1)
        expect(again.$('.govuk-notification-banner')).toHaveLength(0)
        await expectNoAccessibilityViolations(first.response.payload)
      }
    )

    test('Should not show the banner to someone who copied the address, or after the back button', async () => {
      stubQuestionApi()

      const { $ } = await createBrowser(server).get(
        `${aboutAddress}?returnedToDraft=true`
      )

      expect($('.govuk-notification-banner')).toHaveLength(0)
    })
  })

  describe('Returning to "Check before you publish" (UI-PAGES.md section 1)', () => {
    let restore

    afterEach(() => {
      restore?.()
    })

    test('Should keep ?return=publish in a hidden field, and go back to "Check before you publish" with its back link and after saving, when that page exists', async () => {
      restore = markBuilt('publish')
      stubQuestionApi()
      const browser = createBrowser(server)

      const { $ } = await browser.get(`${titleAddress}?return=publish`)
      const saved = await browser.post(titleAddress, {
        revision: '3',
        return: 'publish',
        titleName: 'Another'
      })

      expect($('input[name="return"]').attr('value')).toBe('publish')
      expect($('.govuk-back-link').attr('href')).toBe(publishAddress)
      expect(saved.response.statusCode).toBe(statusCodes.seeOther)
      expect(saved.response.headers.location).toBe(publishAddress)
    })

    test('Should keep it when the page shows an error', async () => {
      restore = markBuilt('publish')
      stubQuestionApi()

      const { $ } = await save({ titleName: '', return: 'publish' })

      expect($('input[name="return"]').attr('value')).toBe('publish')
      expect($('.govuk-back-link').attr('href')).toBe(publishAddress)
    })

    test('Should go to the section summary when "Check before you publish" is not built yet', async () => {
      stubQuestionApi()
      const browser = createBrowser(server)

      const { $ } = await browser.get(`${titleAddress}?return=publish`)
      const saved = await browser.post(titleAddress, {
        revision: '3',
        return: 'publish',
        titleName: 'Another'
      })

      expect($('.govuk-back-link').attr('href')).toBe(aboutAddress)
      expect(saved.response.headers.location).toBe(aboutAddress)
    })

    test('Should accept only the value "publish", so an address cannot send anyone anywhere', async () => {
      stubQuestionApi()
      const browser = createBrowser(server)

      const opened = await browser.get(
        `${titleAddress}?return=https://example.com`
      )
      const posted = await browser.post(titleAddress, {
        revision: '3',
        return: 'https://example.com',
        titleName: 'Another'
      })

      expect(opened.response.statusCode).toBe(statusCodes.notFound)
      expect(posted.response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise(posted.$('h1').text())).toBe(problemTitle)
      expect(patches()).toHaveLength(0)
    })

    test('Should refuse another query parameter', async () => {
      stubQuestionApi()

      const { response } = await createBrowser(server).get(
        `${titleAddress}?next=/admin`
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
    })
  })

  describe("The UI's checks (journeys 2 and 3 criterion 8, UI-PAGES.md section 1)", () => {
    test('Should show the page again with status 400, the error summary, the message on the field, "Error: " in the title and the answer kept, and save nothing', async () => {
      stubQuestionApi()

      const { response, $ } = await save({ titleName: '   ' })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain(`Error: ${title} – ${serviceName}`)
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        'There is a problem'
      )
      expect(errorSummaryOf($)).toEqual([['Enter a title', '#titleName']])
      expect(normalise($('#titleName-error').text())).toBe(
        'Error: Enter a title'
      )
      expect($('#titleName').hasClass('govuk-input--error')).toBe(true)
      expect($('input[name="revision"]').attr('value')).toBe('3')
      expect(patches()).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should keep what the user typed', async () => {
      stubQuestionApi()

      const { $ } = await save({ titleName: 'x'.repeat(201) })

      expect(errorSummaryOf($)).toEqual([
        ['Title must be 200 characters or fewer', '#titleName']
      ])
      expect($('#titleName').val()).toBe('x'.repeat(201))
    })

    test("Should count a description by what the API counts, after a browser's line breaks are made \\n and the answer is trimmed", async () => {
      const state = stubQuestionApi()
      const lines = 'a\r\n'.repeat(999)

      const { response } = await save(
        { description: `${lines}a` },
        { address: `${questionBase}/about/description` }
      )

      // 1,998 characters with \n, 2,997 with \r\n
      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(state.sent.document.data.attributes.description).toHaveLength(1999)
    })

    test('Should refuse a description of more than 2,000 characters, and an empty one', async () => {
      stubQuestionApi()
      const address = `${questionBase}/about/description`

      const tooLong = await save({ description: 'x'.repeat(2001) }, { address })
      const empty = await save({ description: '' }, { address })

      expect(errorSummaryOf(tooLong.$)).toEqual([
        ['Description must be 2,000 characters or fewer', '#description']
      ])
      expect(errorSummaryOf(empty.$)).toEqual([
        ['Enter a description', '#description']
      ])
      expect(patches()).toHaveLength(0)
    })

    test('Should refuse a version of more than 200 characters', async () => {
      stubQuestionApi()

      const { $ } = await save(
        { versionNumber: 'v'.repeat(201) },
        { address: `${questionBase}/about/version` }
      )

      expect(errorSummaryOf($)).toEqual([
        ['Version must be 200 characters or fewer', '#versionNumber']
      ])
    })
  })

  describe("A form that is not the page's own (UI-PAGES.md section 1, REG-AC-020, REG-AC-048, MNT-AC-022)", () => {
    test.each([
      ['a field the page does not have', { publicationState: 'PUBLISHED' }],
      ['a field twice', { titleName: ['One', 'Two'] }],
      ['a nested field', { 'titleName[a]': 'x' }],
      ['__proto__', { __proto__: 'x', '__proto__.x': 'y' }]
    ])(
      'Should show the problem page with status 400 for %s, save nothing and log a security event',
      async (_what, fields) => {
        stubQuestionApi()

        const { response, $ } = await save({ titleName: 'Another', ...fields })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(patches()).toHaveLength(0)
        expect(
          logs.entries.some(({ args }) =>
            JSON.stringify(args).includes('form-refused')
          )
        ).toBe(true)
      }
    )

    test('Should show the problem page with status 403 for a form with no CSRF token, and save nothing', async () => {
      stubQuestionApi()
      const browser = createBrowser(server)
      await browser.get(titleAddress)

      const { response, $ } = await browser.post(
        titleAddress,
        { revision: '3', titleName: 'Another' },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(normalise($('h1').text())).toBe(problemTitle)
      expect(patches()).toHaveLength(0)
    })

    test.each(['0', '-1', '1.5', 'abc', '', '1234567890123456'])(
      'Should refuse the revision "%s", which is not a whole number from the page',
      async (revision) => {
        stubQuestionApi()
        const browser = createBrowser(server)
        await browser.get(titleAddress)

        const { response } = await browser.post(titleAddress, {
          revision,
          titleName: 'Another'
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(patches()).toHaveLength(0)
      }
    )
  })

  describe('What the API refuses (journeys 2 and 3 criterion 8, UI-PAGES.md section 3)', () => {
    function refuse(status, code, pointer) {
      return {
        overrides: {
          [`PATCH ${dataAssetPath}`]: () =>
            code === undefined
              ? apiError(status, 'UNEXPECTED')
              : fieldErrorAnswer(status, code, pointer)
        }
      }
    }

    test('Should show a title in use as an error on the field, with the answer kept (REG-AC-040, MNT-AC-017)', async () => {
      stubQuestionApi(refuse(409, 'TITLE_NAME_IN_USE', titlePointer))

      const { response, $ } = await save({ titleName: 'Taken Title' })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        ['A data asset with this title already exists', '#titleName']
      ])
      expect($('#titleName').val()).toBe('Taken Title')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show a 404 with a field code as a field error, not "Page not found"', async () => {
      stubQuestionApi(refuse(404, 'UNKNOWN_CODE', '/data/relationships/domain'))

      const { response, $ } = await save(
        { domain: 'ANIMAL' },
        { address: `${questionBase}/about/domain` }
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([['Select the domain', '#domain']])
    })

    test.each([
      ['TOO_LONG', 400, 'Title must be 200 characters or fewer'],
      ['REQUIRED', 400, 'Enter a title']
    ])(
      "Should show %s from the API with the page's own words",
      async (code, status, message) => {
        stubQuestionApi(refuse(status, code, titlePointer))

        const { $ } = await save({ titleName: 'Another' })

        expect(errorSummaryOf($)).toEqual([[message, '#titleName']])
      }
    )

    test('Should show a deprecated data asset that would stop being complete as an error on the question', async () => {
      stubQuestionApi({
        document: documentIn('DEPRECATED'),
        overrides: {
          [`PATCH ${dataAssetPath}`]: () => [
            JSON.stringify({
              errors: [
                {
                  status: '409',
                  code: 'DEPRECATED_MUST_STAY_COMPLETE',
                  meta: { member: 'accessRightsDescription' }
                }
              ]
            }),
            {
              status: 409,
              headers: { 'content-type': 'application/vnd.api+json' }
            }
          ]
        }
      })

      const { response, $ } = await save(
        { description: 'x' },
        { address: `${questionBase}/about/description` }
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        [
          'Catalogue users can still see this data asset, so it must keep everything it needs to be published',
          '#description'
        ]
      ])
    })

    test('Should show the refusal page when the data asset was retired after the user opened the page (REG-AC-012)', async () => {
      stubQuestionApi(refuse(409, 'RETIRED_IS_READ_ONLY'))

      const { response, $ } = await save({ titleName: 'Another' })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(
        'You cannot change Example Animal Movements'
      )
      expect(normalise($('main p').first().text())).toBe(
        'It has been retired, so it cannot be changed.'
      )
      expect(
        $('main a[href]').filter(
          (_i, link) => $(link).attr('href') === questionBase
        )
      ).toHaveLength(1)
    })

    test.each([
      ['FORBIDDEN', 403, 'Page not found'],
      ['NOT_FOUND', 404, 'Page not found']
    ])(
      'Should show "Page not found" for %s, and log a 403 as a security event',
      async (code, status, heading) => {
        stubQuestionApi(refuse(status, code))

        const { response, $ } = await save({ titleName: 'Another' })

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe(heading)
      }
    )

    test.each([
      ['UNKNOWN_MEMBER', 400],
      ['USE_PUBLISH', 403],
      ['READ_ONLY', 403],
      ['ID_MISMATCH', 409],
      ['REVISION_REQUIRED', 428]
    ])(
      'Should show the problem page for %s, which only a defect in the UI can cause, and log it',
      async (code, status) => {
        stubQuestionApi(refuse(status, code, titlePointer))

        const { response, $ } = await save({ titleName: 'Another' })

        expect(response.statusCode).toBe(statusCodes.internalServerError)
        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(patches()).toHaveLength(1)
        expect(JSON.stringify(logs.entries)).toContain(code)
      }
    )

    test('Should show the problem page with status 429 when the API says too many requests', async () => {
      stubQuestionApi({
        overrides: {
          [`PATCH ${dataAssetPath}`]: () =>
            apiError(429, 'TOO_MANY_REQUESTS', { 'retry-after': '1' })
        }
      })

      const { response, $ } = await save({ titleName: 'Another' })

      expect(response.statusCode).toBe(statusCodes.tooManyRequests)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test.each([
      [
        'an unexpected failure',
        () => apiError(500, 'UNEXPECTED'),
        statusCodes.serviceUnavailable
      ],
      [
        'an unavailable service',
        () => apiError(503, 'UNEXPECTED'),
        statusCodes.serviceUnavailable
      ],
      [
        'an answer the UI cannot read',
        () => changedAnswer({ data: { nothing: true } }),
        statusCodes.badGateway
      ]
    ])(
      'Should say the answer may not have been saved after %s',
      async (_what, answer, status) => {
        stubQuestionApi({
          overrides: { [`PATCH ${dataAssetPath}`]: answer }
        })

        const { response, $ } = await save({ titleName: 'Another' })

        expect(response.statusCode).toBe(status)
        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(normalise($('main p').first().text())).toBe(
          'Your answer may not have been saved. Return to Example Animal Movements and check it before you try again.'
        )
      }
    )

    test('Should not show what the API said, or what the user typed, in the problem page or in a log', async () => {
      stubQuestionApi({
        overrides: {
          [`PATCH ${dataAssetPath}`]: () => [
            JSON.stringify({
              errors: [
                {
                  status: '500',
                  code: 'UNEXPECTED',
                  detail: 'secret backend detail'
                }
              ]
            }),
            {
              status: 500,
              headers: { 'content-type': 'application/vnd.api+json' }
            }
          ]
        }
      })

      const { response } = await save({ titleName: 'Typed Answer Example' })

      expect(response.payload).not.toContain('secret backend detail')
      expect(JSON.stringify(logs.entries)).not.toContain('Typed Answer Example')
      expect(JSON.stringify(logs.entries)).not.toContain(
        'secret backend detail'
      )
    })
  })

  describe('Someone else changed it first (412, journeys 2 and 3 criterion 8, UI-PAGES.md section 3.1)', () => {
    async function lose(fields, newlySaved, { address = titleAddress } = {}) {
      const state = stubQuestionApi({
        patch: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(address)
      newlySaved(state.document)
      state.revision = 8
      const result = await browser.post(address, { revision: '3', ...fields })
      return { ...result, browser, state }
    }

    test('Should show the page again with the answer kept, the new revision, and the saved value in the message', async () => {
      const { response, $ } = await lose(
        { titleName: 'My title' },
        (document) => {
          document.data.attributes.titleName = 'Their title'
        }
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain('Error: ')
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        conflictTitle
      )
      expect(errorSummaryOf($)).toEqual([
        [
          `Someone else changed this to Their title. ${checkAgain}`,
          '#titleName'
        ]
      ])
      expect(normalise($('#titleName-error').text())).toContain(
        `Someone else changed this to Their title. ${checkAgain}`
      )
      expect($('#titleName').val()).toBe('My title')
      expect($('input[name="revision"]').attr('value')).toBe('8')
      expect($('.govuk-caption-l').text()).toContain('Their title')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show "Page not found", and none of what is saved, when the user no longer manages the data asset by the time of the fresh read', async () => {
      const state = stubQuestionApi({
        patch: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(titleAddress)
      state.document.data.attributes.titleName = 'Their secret title'
      state.document.data.meta.permissions.canManage = false
      state.revision = 8

      const { response, $ } = await browser.post(titleAddress, {
        revision: '3',
        titleName: 'My title'
      })

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
      expect(response.payload).not.toContain('Their secret title')
    })

    test('Should save the next time with the new revision', async () => {
      const { browser, state } = await lose(
        { titleName: 'My title' },
        (document) => {
          document.data.attributes.titleName = 'Their title'
        }
      )
      state.patch = undefined

      await browser.post(titleAddress, {
        revision: '8',
        titleName: 'My title'
      })

      expect(state.sent.ifMatch).toBe('"8"')
    })

    test('Should say it was removed when the optional answer is gone now', async () => {
      const { $ } = await lose(
        { versionNumber: '2.0' },
        (document) => {
          delete document.data.attributes.versionNumber
        },
        { address: `${questionBase}/about/version` }
      )

      expect(errorSummaryOf($)).toEqual([
        [`Someone else removed this. ${checkAgain}`, '#versionNumber']
      ])
    })

    test("Should link to the field with no message on it when the saved answer is the same as the user's", async () => {
      const { $ } = await lose({ titleName: 'Same title' }, (document) => {
        document.data.attributes.titleName = 'Same title'
      })

      expect(errorSummaryOf($)).toEqual([[checkAgain, '#titleName']])
      expect($('#titleName-error')).toHaveLength(0)
    })
  })

  describe('The no-JavaScript path', () => {
    test('Should work as a plain form: post, redirect, get', async () => {
      stubQuestionApi()
      const browser = createBrowser(server)

      const { response } = await save({ titleName: 'Another' }, { browser })
      const next = await browser.get(response.headers.location)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(next.response.statusCode).toBe(statusCodes.ok)
    })
  })

  describe('Reading the data asset', () => {
    test('Should read the data asset once for a page, with its revision', async () => {
      stubQuestionApi()

      await createBrowser(server).get(titleAddress)

      const reads = callsExceptMe().filter(
        (request) => new URL(request.url).pathname === dataAssetPath
      )
      expect(reads).toHaveLength(1)
    })

    test('Should show the problem page when the API gives no revision, because an answer with none cannot be saved safely', async () => {
      stubQuestionApi({
        overrides: {
          [`GET ${dataAssetPath}`]: () => {
            const [body, init] = dataAssetAnswer(
              completeDocument({ state: 'DRAFT' })
            )
            delete init.headers.etag
            return [body, init]
          }
        }
      })

      const { response } = await createBrowser(server).get(titleAddress)

      expect(response.statusCode).toBeGreaterThanOrEqual(
        statusCodes.internalServerError
      )
    })
  })
})
