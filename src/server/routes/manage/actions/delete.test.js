import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import {
  base,
  deleteAddress,
  deletedAddress,
  lookedUp,
  refusalAnswer,
  stubActionsApi
} from '#/test-helpers/actions.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  completeDocument,
  dataAssetPath,
  identifier
} from '#/test-helpers/manage-data-asset.js'

/**
 * Deleting a draft (UI-PAGES.md sections 5.16 and 5.18, journeys 2 and 3
 * criterion 14, D42, and the design review's interim decisions 5 and 7): a
 * question that asks the user to confirm, with the warning button that names the
 * action, and a page for each refusal, not an error message.
 */

const title = 'Example Animal Movements'
const question = `Are you sure you want to delete ${title}?`
const linkedIdentifiers = ['DA21111', 'DA21112', 'DA21113']
const unseen = 'a data asset you do not manage'

describe('Delete a draft (UI-PAGES.md section 5.16)', () => {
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

  /** A draft the user may delete (and retire) */
  const draft = (permissions = { canDelete: true, canRetire: true }) =>
    completeDocument({ state: 'DRAFT', permissions })

  async function confirm(answer, { browser, revision = '3' } = {}) {
    const user = browser ?? createBrowser(server)
    await user.get(deleteAddress)
    return user.post(deleteAddress, {
      revision,
      ...(answer === undefined ? {} : { confirm: answer })
    })
  }

  const deletes = () =>
    backendRequests().filter((request) => request.method === 'DELETE')

  const callsExceptMe = () =>
    backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  function listOf($) {
    return $('main ul.govuk-list--bullet li')
      .toArray()
      .map((item) => normalise($(item).text()))
  }

  describe('The question', () => {
    test('Should ask it as the heading, with inline Yes and No and the warning button that names the action', async () => {
      stubActionsApi({ document: draft() })

      const { response, $ } = await createBrowser(server).get(deleteAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `${question} – Livestock Data Catalogue`
      )
      expect($('h1')).toHaveLength(1)
      expect(normalise($('fieldset legend h1').text())).toBe(question)
      expect(normalise($('.govuk-caption-l').text())).toBe(title)
      expect(
        $('.govuk-radios--inline input')
          .toArray()
          .map((input) => $(input).attr('value'))
      ).toEqual(['yes', 'no'])
      expect($('input:checked')).toHaveLength(0)
      const button = $('main form[method="post"] button')
      expect(normalise(button.text())).toBe('Delete data asset')
      expect(button.hasClass('govuk-button--warning')).toBe(true)
      expect($('.govuk-back-link').attr('href')).toBe(base)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say nothing about what saving does to the catalogue, because a draft is not in it', async () => {
      stubActionsApi({ document: draft() })

      const { $ } = await createBrowser(server).get(deleteAddress)

      expect($('.govuk-warning-text')).toHaveLength(0)
      expect($('.govuk-inset-text')).toHaveLength(0)
    })

    test('Should ask the user to choose when they send no answer, with the title in the message', async () => {
      const state = stubActionsApi({ document: draft() })

      const { response, $ } = await confirm()

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain(`Error: ${question}`)
      expect(errorSummaryOf($)).toEqual([
        [`Select yes if you want to delete ${title}`, '#confirm']
      ])
      expect(state.requests).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should refuse an answer that is neither Yes nor No', async () => {
      const state = stubActionsApi({ document: draft() })

      const { response } = await confirm('maybe')

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(state.requests).toHaveLength(0)
    })
  })

  describe('Deleting (criterion 14)', () => {
    test('Should delete with the revision the page was opened at after "Yes", and go to the outcome page with nothing in the address', async () => {
      const state = stubActionsApi({ document: draft(), revision: 9 })
      const browser = createBrowser(server)
      const opened = await browser.get(deleteAddress)

      const { response } = await browser.post(deleteAddress, {
        revision: opened.$('input[name="revision"]').attr('value'),
        confirm: 'yes'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(deletedAddress)
      expect(state.requests).toEqual([
        {
          method: 'DELETE',
          path: dataAssetPath,
          ifMatch: '"9"',
          document: undefined
        }
      ])
    })

    test('Should leave everything as it is and return to the overview after "No"', async () => {
      const state = stubActionsApi({ document: draft() })

      const { response } = await confirm('no')

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(base)
      expect(state.requests).toHaveLength(0)
    })

    test('Should log the data asset by identifier only, never a title', async () => {
      stubActionsApi({ document: draft() })

      await confirm('yes')

      const saved = logs.entries.find(({ args }) =>
        JSON.stringify(args).includes('data-asset-deleted')
      )
      expect(saved.level).toBe('info')
      expect(saved.args[0].record).toEqual({
        type: 'dataAssets',
        id: identifier,
        dataAsset: identifier
      })
      expect(logs.text()).not.toContain(title)
    })
  })

  describe('A draft that other data assets link to (D42)', () => {
    const linked = (ids = linkedIdentifiers, others = 0) =>
      refusalAnswer(409, 'DRAFT_IS_LINKED', {
        dataAssetIdentifiers: ids,
        otherDataAssetCount: others
      })

    const lookups = {
      DA21111: lookedUp('DA21111', 'Example Linking One'),
      DA21112: lookedUp('DA21112', 'Example Linking Two'),
      DA21113: lookedUp('DA21113', 'Example Linking Three')
    }

    test('Should show a page after "Yes", not an error message, that lists the data assets that link to it and says it can be retired instead', async () => {
      stubActionsApi({
        document: draft(),
        lookups,
        answer: () => linked()
      })

      const { response, $ } = await confirm('yes')

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect($('title').text()).toContain(
        `You cannot delete ${title} – Livestock Data Catalogue`
      )
      expect(normalise($('h1').text())).toBe(`You cannot delete ${title}`)
      expect($('.govuk-error-summary')).toHaveLength(0)
      expect(normalise($('main p').first().text())).toBe(
        `Other data assets link to ${title}, so deleting it would break their links:`
      )
      expect(listOf($)).toEqual([
        'Example Linking One',
        'Example Linking Two',
        'Example Linking Three'
      ])
      expect(normalise($('main').text())).toContain(
        'You can retire it instead. A catalogue administrator can remove the links.'
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should count the data assets the user cannot see, each as "a data asset you do not manage"', async () => {
      stubActionsApi({
        document: draft(),
        lookups,
        answer: () => linked(['DA21111'], 2)
      })

      const { $ } = await confirm('yes')

      expect(listOf($)).toEqual(['Example Linking One', unseen, unseen])
    })

    test('Should count one the API listed but that cannot be read now as one the user does not manage', async () => {
      stubActionsApi({
        document: draft(),
        lookups: { DA21111: lookups.DA21111 },
        answer: () => linked(['DA21111', 'DA21112'], 0)
      })

      const { $ } = await confirm('yes')

      expect(listOf($)).toEqual(['Example Linking One', unseen])
    })

    test('Should count them all when none can be seen', async () => {
      stubActionsApi({
        document: draft(),
        answer: () => linked([], 3)
      })

      const { $ } = await confirm('yes')

      expect(listOf($)).toEqual([unseen, unseen, unseen])
    })

    test('Should list nothing, and still explain, when the API gives neither identifiers nor a count', async () => {
      stubActionsApi({
        document: draft(),
        answer: () => refusalAnswer(409, 'DRAFT_IS_LINKED')
      })

      const { response, $ } = await confirm('yes')

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(`You cannot delete ${title}`)
      expect(listOf($)).toEqual([])
      expect(normalise($('main').text())).toContain(
        'You can retire it instead.'
      )
    })

    test('Should bound the list, and say how many more there are', async () => {
      const allowed = '123456789ABCDEFGHJKMNPQRSTUVWXYZ'
      const identifiers = Array.from(
        { length: 25 },
        (_unused, index) => `DA1111${allowed[index]}`
      )
      stubActionsApi({
        document: draft(),
        answer: () => linked(identifiers, 5)
      })

      const { $ } = await confirm('yes')

      const items = listOf($)
      expect(items).toHaveLength(21)
      expect(items.at(-1)).toBe('and 10 more')
    })

    test('Should link to retire it, with its title, and to return to it, in that order, as tested (D42)', async () => {
      stubActionsApi({ document: draft(), lookups, answer: () => linked() })

      const { $ } = await confirm('yes')

      const links = $('main a.govuk-link')
        .toArray()
        .map((link) => [normalise($(link).text()), $(link).attr('href')])
      expect(links).toEqual([
        [`Retire ${title}`, `${base}/retire`],
        [`Return to ${title}`, base]
      ])
    })

    test('Should not offer to retire it when the user may not', async () => {
      stubActionsApi({
        document: draft({ canDelete: true, canRetire: false }),
        lookups,
        answer: () => linked()
      })

      const { $ } = await confirm('yes')

      expect($('main a:contains("Retire")')).toHaveLength(0)
      expect($('main a:contains("Return to")').attr('href')).toBe(base)
    })

    test('Should escape a title the API sends', async () => {
      stubActionsApi({
        document: draft(),
        lookups: {
          DA21111: lookedUp('DA21111', '<img src=x onerror=alert(1)>')
        },
        answer: () => linked(['DA21111'])
      })

      const { response, $ } = await confirm('yes')

      expect(response.payload).not.toContain('<img src=x')
      expect(listOf($)).toEqual(['<img src=x onerror=alert(1)>'])
    })

    test.each([
      ['an error from the API', () => apiError(500, 'UNEXPECTED')],
      ['the API being unavailable', () => apiError(503, 'UNEXPECTED')],
      ['a sign-in refusal', () => apiError(401, 'invalid_token')],
      ['an answer the UI cannot read', () => ['{"data": 1}', { status: 200 }]],
      [
        'no answer at all',
        () => {
          throw new Error('The network is down')
        }
      ]
    ])(
      'Should count a linking data asset whose title cannot be read, because of %s, as one the user does not manage, and still show the refusal',
      async (_name, failure) => {
        stubActionsApi({
          document: draft(),
          lookups: { DA21112: lookups.DA21112 },
          overrides: { 'GET /v1/data-assets/DA21111': failure },
          answer: () => linked(['DA21111', 'DA21112'])
        })

        const { response, $ } = await confirm('yes')

        expect(response.statusCode).toBe(statusCodes.conflict)
        expect(normalise($('h1').text())).toBe(`You cannot delete ${title}`)
        expect(listOf($)).toEqual([unseen, 'Example Linking Two'])
      }
    )

    test('Should read the titles no more than 5 at a time', async () => {
      const allowed = '123456789ABCDEFGHJKMNPQRSTUVWXYZ'
      const identifiers = Array.from(
        { length: 12 },
        (_unused, index) => `DA1111${allowed[index]}`
      )
      let reading = 0
      let mostAtOnce = 0
      const slowLookup = (identifier) => async () => {
        reading += 1
        mostAtOnce = Math.max(mostAtOnce, reading)
        await new Promise((resolve) => setTimeout(resolve, 10))
        reading -= 1
        return lookedUp(identifier, `Example ${identifier}`)
      }
      stubActionsApi({
        document: draft(),
        overrides: Object.fromEntries(
          identifiers.map((identifier) => [
            `GET /v1/data-assets/${identifier}`,
            slowLookup(identifier)
          ])
        ),
        answer: () => linked(identifiers)
      })

      const { $ } = await confirm('yes')

      expect(listOf($)).toEqual(
        identifiers.map((identifier) => `Example ${identifier}`)
      )
      expect(mostAtOnce).toBe(5)
    })
  })

  describe('Other refusals', () => {
    test('Should say a data asset that has been published can only be deprecated or retired (PUBLISHED_CANNOT_BE_DELETED)', async () => {
      stubActionsApi({
        document: draft(),
        answer: () => refusalAnswer(409, 'PUBLISHED_CANNOT_BE_DELETED')
      })

      const { response, $ } = await confirm('yes')

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(`You cannot delete ${title}`)
      expect(normalise($('main').text())).toContain(
        'It has been published, so it can only be deprecated or retired.'
      )
      expect($('main a:contains("Return to")').attr('href')).toBe(base)
      expect($('.govuk-error-summary')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say what it is now when someone else changed its state first (INVALID_STATE_CHANGE)', async () => {
      stubActionsApi({
        document: draft(),
        answer: (_request, current) => {
          current.document = completeDocument({ state: 'PUBLISHED' })
          return refusalAnswer(409, 'INVALID_STATE_CHANGE')
        }
      })

      const { response, $ } = await confirm('yes')

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect($('title').text()).toContain(`You cannot delete ${title}`)
      expect(normalise($('main').text())).toContain(
        'Someone may have changed it since you opened the page. It is now Published.'
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should not say what it is now when its state has no name', async () => {
      stubActionsApi({
        document: draft(),
        answer: (_request, current) => {
          current.document.data.relationships.publicationState = {
            data: { type: 'publicationStates', id: 'SOMETHING_NEW' }
          }
          return refusalAnswer(409, 'INVALID_STATE_CHANGE')
        }
      })

      const { $ } = await confirm('yes')

      expect(normalise($('main').text())).toContain(
        'Someone may have changed it since you opened the page.'
      )
      expect(normalise($('main').text())).not.toContain('It is now')
    })

    test('Should show a page, never the question again, and say what it is now, when someone else changed it first (412)', async () => {
      stubActionsApi({
        document: draft(),
        answer: (_request, current) => {
          current.document = completeDocument({ state: 'PUBLISHED' })
          return apiError(412, 'REVISION_MISMATCH')
        }
      })

      const { response, $ } = await confirm('yes')

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect($('title').text()).toContain(`You cannot delete ${title}`)
      expect(normalise($('h1').text())).toBe(`You cannot delete ${title}`)
      expect(normalise($('main').text())).toContain(
        'Someone may have changed it since you opened the page. It is now Published.'
      )
      expect($('main a:contains("Return to")').attr('href')).toBe(base)
      expect($('main form')).toHaveLength(0)
      expect($('.govuk-error-summary')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say the answer may not have been saved when the API did not answer', async () => {
      stubActionsApi({
        document: draft(),
        answer: () => apiError(503, 'UNEXPECTED')
      })

      const { response, $ } = await confirm('yes')

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('main').text())).toContain(
        `Your answer may not have been saved. Return to ${title} and check it before you try again.`
      )
    })
  })

  describe('Who can use it', () => {
    test.each([
      ['a published data asset', completeDocument({ state: 'PUBLISHED' })],
      [
        'a draft the user may not delete',
        completeDocument({ state: 'DRAFT', permissions: { canDelete: false } })
      ],
      ['a retired data asset', completeDocument({ state: 'RETIRED' })]
    ])(
      'Should show "Page not found" for %s when the page is opened',
      async (_name, document) => {
        stubActionsApi({ document })

        const { response, $ } = await createBrowser(server).get(deleteAddress)

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe('Page not found')
      }
    )

    test('Should send a save for a data asset that cannot be deleted now to the API, whose refusal is the page', async () => {
      const state = stubActionsApi({
        document: completeDocument({ state: 'PUBLISHED' }),
        answer: () => refusalAnswer(409, 'PUBLISHED_CANNOT_BE_DELETED')
      })
      const browser = createBrowser(server)
      await browser.get(base)

      const { response, $ } = await browser.post(deleteAddress, {
        revision: '3',
        confirm: 'yes'
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(`You cannot delete ${title}`)
      expect(state.requests).toHaveLength(1)
    })

    test('Should show a catalogue user "Page not found" on GET and POST, and read nothing', async () => {
      stubActionsApi({ roles: ['CatalogueUser'], document: draft() })
      const browser = createBrowser(server)

      const get = await browser.get(deleteAddress)
      const post = await browser.post(deleteAddress, {
        revision: '3',
        confirm: 'yes'
      })

      expect(get.response.statusCode).toBe(statusCodes.notFound)
      expect(post.response.statusCode).toBe(statusCodes.notFound)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show "Page not found" on GET and POST for a data asset the user does not manage', async () => {
      stubActionsApi({
        document: draft({ canManage: false, canDelete: true })
      })
      const browser = createBrowser(server)

      const get = await browser.get(deleteAddress)
      const post = await browser.post(deleteAddress, {
        revision: '3',
        confirm: 'yes'
      })

      expect(get.response.statusCode).toBe(statusCodes.notFound)
      expect(post.response.statusCode).toBe(statusCodes.notFound)
      expect(deletes()).toHaveLength(0)
      expect(logs.text()).toContain('manage-page-refused')
    })

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s',
      async (code, status) => {
        stubActionsApi({
          overrides: { [`GET ${dataAssetPath}`]: () => apiError(status, code) }
        })

        const { response } = await createBrowser(server).get(deleteAddress)

        expect(response.statusCode).toBe(statusCodes.notFound)
      }
    )

    test('Should let an administrator who manages the draft delete it', async () => {
      const state = stubActionsApi({
        roles: ['Administrator'],
        document: draft()
      })

      const { response } = await confirm('yes')

      expect(response.headers.location).toBe(deletedAddress)
      expect(state.requests).toHaveLength(1)
    })

    test('Should send someone who is not signed in to sign in on GET, and say the answer was not saved on POST', async () => {
      stubActionsApi({ document: draft() })
      const browser = createBrowser(server, null)

      const get = await browser.get(deleteAddress)
      const post = await browser.post(deleteAddress, {})

      expect([statusCodes.found, statusCodes.seeOther]).toContain(
        get.response.statusCode
      )
      expect(get.response.headers.location).toContain('/auth/sign-in')
      expect(post.response.statusCode).toBe(statusCodes.unauthorized)
      expect(post.$('main h1 + p').text()).toContain(
        'We did not save your answer.'
      )
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should refuse a POST with no CSRF token, and send nothing', async () => {
      const state = stubActionsApi({ document: draft() })
      const browser = createBrowser(server)
      await browser.get(deleteAddress)

      const { response } = await browser.post(
        deleteAddress,
        { revision: '3', confirm: 'yes' },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(state.requests).toHaveLength(0)
    })

    test('Should refuse a form with a field the page does not have, and send nothing', async () => {
      const state = stubActionsApi({ document: draft() })
      const browser = createBrowser(server)
      await browser.get(deleteAddress)

      const { response } = await browser.post(deleteAddress, {
        revision: '3',
        confirm: 'yes',
        identifier: 'DA99999'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(logs.text()).toContain('form-refused')
      expect(state.requests).toHaveLength(0)
    })
  })
})
