import { vi } from 'vitest'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  clearReferenceDataCache,
  getReferenceList
} from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import {
  administratorHandlers,
  captureLogs,
  normalise
} from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  fieldErrorAnswer,
  referenceListAnswer,
  referenceValueResource,
  resourceAnswer
} from '#/test-helpers/records.js'

const listAddress = '/admin/reference-lists'
const problemTitle = 'Sorry, there is a problem with the service'
const created = 201
const payloadTooLarge = 413
const maxCode = 50
const maxName = 200
const maxDescription = 2000
const maxMember = 200
const maxAddress = 2048
const codeMessage =
  'Code must be capital letters, numbers, underscores or hyphens'
const addressMessage =
  'Enter the address in the correct format, like https://www.example.com'
const codePointer = '/data/attributes/code'
const namePointer = '/data/attributes/name'
const deliveryMechanismMessage =
  'API, event stream, file and database view are ways to deliver data. Add them as distribution types instead'

/**
 * The 13 lists that take new values: the story, the address, the JSON:API
 * type, the list's name, what one value is called in the story, and the
 * questions the add page asks.
 */
const addableLists = [
  [
    'S02',
    'organisation-types',
    'organisationTypes',
    'Organisation types',
    'Organisation Type'
  ],
  [
    'S08',
    'data-asset-types',
    'dataAssetTypes',
    'Data asset types',
    'Data Asset Type'
  ],
  ['S09', 'domains', 'domains', 'Domains', 'Domain'],
  [
    'S10',
    'data-asset-lifecycle-states',
    'dataAssetLifecycleStates',
    'Data asset lifecycle states',
    'Data Asset Lifecycle State'
  ],
  [
    'S11',
    'publication-states',
    'publicationStates',
    'Publication states',
    'Publication State'
  ],
  ['S13', 'categories', 'categories', 'Categories', 'Category'],
  ['S15', 'jurisdictions', 'jurisdictions', 'Jurisdictions', 'Jurisdiction'],
  [
    'S17',
    'data-asset-governance-roles',
    'dataAssetGovernanceRoles',
    'Data asset governance roles',
    'Data Asset Governance Role'
  ],
  [
    'S19',
    'distribution-types',
    'distributionTypes',
    'Distribution types',
    'Distribution Type'
  ],
  ['S20', 'access-methods', 'accessMethods', 'Access methods', 'Access Method'],
  [
    'S21',
    'distribution-formats',
    'distributionFormats',
    'Distribution formats',
    'Distribution Format'
  ],
  [
    'S22',
    'authentication-methods',
    'authenticationMethods',
    'Authentication methods',
    'Authentication Method'
  ],
  ['S23', 'licences', 'licences', 'Licences', 'Licence']
]

/** The questions each list's page asks, by label */
const questionsOf = {
  categories: [
    'Code',
    'Name',
    'Description (optional)',
    'Vocabulary address (optional)'
  ],
  jurisdictions: [
    'Code',
    'Name',
    'Description (optional)',
    'Address (optional)'
  ],
  'distribution-formats': [
    'Code',
    'Name',
    'Description (optional)',
    'Media type (optional)'
  ],
  licences: ['Code', 'Name', 'Version (optional)', 'Address (optional)']
}
const plainQuestions = ['Code', 'Name', 'Description (optional)']

const savedMessage = 'A user saved a change to the catalogue'

/** The lines logged about a save: there is at most one for each save */
function savedLines(logs) {
  return logs.entries.filter(({ args }) => args[1] === savedMessage)
}

const validAnswers = {
  code: 'LIVESTOCK_UNIT',
  name: 'Livestock Unit',
  description: 'A made-up value'
}

/** A licence has no description, so a form for it must not send one */
function answersFor(slug) {
  return slug === 'licences'
    ? { code: validAnswers.code, name: validAnswers.name }
    : validAnswers
}

describe('Add a reference value (S02, S08 to S13, S15 to S17, S19 to S23, S25)', () => {
  let server
  let logs
  let sent

  beforeAll(async () => {
    server = await createServer()
    logs = captureLogs(server)
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  /** Answers a POST to any list by saving it and sending it back as added */
  function addedHandler(type) {
    return async (request) => {
      sent = await request.json()
      return resourceAnswer(
        referenceValueResource(type, sent.data.attributes),
        null,
        created
      )
    }
  }

  function stubApi(slug, type, overrides = {}) {
    stubBackend(
      administratorHandlers({
        [`POST /v1/${slug}`]: addedHandler(type),
        ...overrides
      })
    )
  }

  beforeEach(() => {
    sent = undefined
    logs.clear()
    clearReferenceDataCache()
    stubApi('domains', 'domains')
  })

  function postsTo(slug) {
    return backendRequests().filter(
      (request) =>
        request.method === 'POST' &&
        new URL(request.url).pathname === `/v1/${slug}`
    )
  }

  function add(slug, fields) {
    return createBrowser(server).submit(
      `${listAddress}/${slug}/add`,
      `${listAddress}/${slug}/add`,
      fields
    )
  }

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  describe('The page', () => {
    test.each(addableLists)(
      '%s: Should ask the questions of %s, with its name in the title, and save with "Save value"',
      async (_story, slug, _type, name) => {
        const { response, $ } = await createBrowser(server).get(
          `${listAddress}/${slug}/add`
        )

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('title').text()).toContain(
          `Add a value to ${name} – Livestock Data Catalogue`
        )
        expect(normalise($('h1').text())).toBe(`Add a value to ${name}`)
        expect(
          $('main form label')
            .toArray()
            .map((label) => normalise($(label).text()))
        ).toEqual(questionsOf[slug] ?? plainQuestions)
        expect(normalise($('main button.govuk-button').text())).toBe(
          'Save value'
        )
        expect($('.govuk-back-link').attr('href')).toBe(
          `${listAddress}/${slug}`
        )
      }
    )

    test.each(addableLists)(
      '%s: Should have no accessibility problems on the page to add a value to %s',
      async (_story, slug) => {
        const { response } = await createBrowser(server).get(
          `${listAddress}/${slug}/add`
        )

        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should give the code its hint, and say not to include personal data in the description', async () => {
      const { $ } = await createBrowser(server).get(
        `${listAddress}/domains/add`
      )

      expect(normalise($('#code-hint').text())).toBe(
        'Capital letters, numbers, underscores or hyphens, for example LIVESTOCK_UNIT'
      )
      expect($('#code').attr('spellcheck')).toBe('false')
      expect(normalise($('#description-hint').text())).toBe(
        'Do not include personal data or anything above OFFICIAL'
      )
      expect($('.govuk-character-count').attr('data-maxlength')).toBe(
        String(maxDescription)
      )
    })

    test('Should hint at an address, a version and a media type, and not check addresses for spelling', async () => {
      const licences = (
        await createBrowser(server).get(`${listAddress}/licences/add`)
      ).$
      const formats = (
        await createBrowser(server).get(
          `${listAddress}/distribution-formats/add`
        )
      ).$

      expect(normalise(licences('#versionNumber-hint').text())).toBe(
        'For example, 3.0'
      )
      expect(normalise(licences('#reference-hint').text())).toBe(
        'For example, https://www.example.com'
      )
      expect(licences('#reference').attr('spellcheck')).toBe('false')
      expect(normalise(formats('#mediaType-hint').text())).toBe(
        'For example, text/csv'
      )
    })

    test('Should be a POST form with the CSRF token, that checks nothing in the browser', async () => {
      const browser = createBrowser(server)
      const { $ } = await browser.get(`${listAddress}/domains/add`)
      const form = $('main form')

      expect(form.attr('method')).toBe('post')
      expect(form.attr('novalidate')).toBeDefined()
      expect(form.find('input[name="crumb"]').attr('value')).toBe(
        browser.jar.crumb
      )
      expect($('[required]')).toHaveLength(0)
    })

    test.each([
      'update-frequencies',
      'relationship-types',
      'security-classifications'
    ])(
      'Should show "Page not found" for the page to add a value to %s, which is a code list, on GET and POST, and send nothing to the API',
      async (slug) => {
        const browser = createBrowser(server)
        const get = await browser.get(`${listAddress}/${slug}/add`)
        const post = await browser.post(
          `${listAddress}/${slug}/add`,
          validAnswers
        )

        expect(get.response.statusCode).toBe(statusCodes.notFound)
        expect(post.response.statusCode).toBe(statusCodes.notFound)
        expect(normalise(get.$('h1').text())).toBe('Page not found')
        expect(postsTo(slug)).toHaveLength(0)
      }
    )

    test('Should show "Page not found" for a list that does not exist', async () => {
      const { response } = await createBrowser(server).get(
        `${listAddress}/colours/add`
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('Add a new value', () => {
    test.each(addableLists)(
      '%s: Add a new %s value',
      async (_story, slug, type, name) => {
        stubApi(slug, type)
        const browser = createBrowser(server)
        await browser.get(`${listAddress}/${slug}/add`)

        const { response } = await browser.post(`${listAddress}/${slug}/add`, {
          code: 'livestock_unit',
          name: 'Livestock Unit'
        })

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(`${listAddress}/${slug}`)
        expect(sent).toEqual({
          data: {
            type,
            attributes: { code: 'LIVESTOCK_UNIT', name: 'Livestock Unit' }
          }
        })
        const [post] = postsTo(slug)
        expect(post.headers.get('authorization')).toBe(
          'Bearer fake-access-token'
        )
        expect(post.headers.get('if-match')).toBeNull()
        const { $ } = await browser.get(`${listAddress}/${slug}`)
        expect(normalise($('.govuk-notification-banner__heading').text())).toBe(
          'Value added. Its code is LIVESTOCK_UNIT'
        )
        expect(name).toBeDefined()
      }
    )

    test('Should show a success message on the list, once, before the heading', async () => {
      const browser = createBrowser(server)
      await browser.get(`${listAddress}/domains/add`)
      await browser.post(`${listAddress}/domains/add`, validAnswers)

      const first = await browser.get(`${listAddress}/domains`)
      const second = await browser.get(`${listAddress}/domains`)

      const banner = first.$('.govuk-notification-banner--success')
      expect(
        normalise(banner.find('.govuk-notification-banner__title').text())
      ).toBe('Success')
      expect(
        banner.nextAll('h1').length +
          banner.next('h1').length +
          banner.nextAll('.govuk-caption-xl').length
      ).toBeGreaterThan(0)
      expect(second.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should send the description and trim every answer, and leave out a description left blank', async () => {
      await add('domains', {
        code: '  LIVESTOCK_UNIT  ',
        name: '  Livestock Unit  ',
        description: '  A made-up value  '
      })
      expect(sent.data.attributes).toEqual({
        code: 'LIVESTOCK_UNIT',
        name: 'Livestock Unit',
        description: 'A made-up value'
      })

      await add('domains', { ...validAnswers, description: '   ' })
      expect(sent.data.attributes).toEqual({
        code: 'LIVESTOCK_UNIT',
        name: 'Livestock Unit'
      })
    })

    test('Should count a line break as one character, as the API does, and send it as \\n', async () => {
      const description = `${'line\r\n'.repeat(399)}lines`

      const { response } = await add('domains', {
        ...validAnswers,
        description
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.data.attributes.description).toBe(
        `${'line\n'.repeat(399)}lines`
      )
    })

    test('Should accept answers of exactly the longest length', async () => {
      const { response } = await add('domains', {
        code: 'C'.repeat(maxCode),
        name: 'n'.repeat(maxName),
        description: 'd'.repeat(maxDescription)
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
    })

    test('Should add a category with its vocabulary address, and a jurisdiction with its address', async () => {
      stubApi('categories', 'categories')
      await add('categories', {
        ...validAnswers,
        vocabularyReference: 'https://vocabulary.example.gov.uk/movement'
      })
      expect(sent.data.attributes.vocabularyReference).toBe(
        'https://vocabulary.example.gov.uk/movement'
      )

      stubApi('jurisdictions', 'jurisdictions')
      await add('jurisdictions', {
        ...validAnswers,
        reference: 'http://reference.example.gov.uk/gb-eng'
      })
      expect(sent.data.attributes.reference).toBe(
        'http://reference.example.gov.uk/gb-eng'
      )
    })

    test('Should add a distribution format with its media type, and leave it out when blank', async () => {
      stubApi('distribution-formats', 'distributionFormats')
      await add('distribution-formats', {
        ...validAnswers,
        mediaType: 'text/csv'
      })
      expect(sent.data.attributes.mediaType).toBe('text/csv')

      await add('distribution-formats', { ...validAnswers, mediaType: '' })
      expect(sent.data.attributes).not.toHaveProperty('mediaType')
    })

    test('Should add a licence with its version and address, and no description', async () => {
      stubApi('licences', 'licences')
      await add('licences', {
        code: 'ogl',
        name: 'Open Government Licence',
        versionNumber: '3.0',
        reference: 'https://www.example.gov.uk/licence'
      })

      expect(sent).toEqual({
        data: {
          type: 'licences',
          attributes: {
            code: 'OGL',
            name: 'Open Government Licence',
            versionNumber: '3.0',
            reference: 'https://www.example.gov.uk/licence'
          }
        }
      })
    })

    test('Should show the new value on the list at once, because an administrator reads the list from the API (UD11)', async () => {
      const values = [
        referenceValueResource('domains', { code: 'ANIMAL', name: 'Animal' })
      ]
      stubApi('domains', 'domains', {
        'GET /v1/domains': () => referenceListAnswer(values),
        'POST /v1/domains': async (request) => {
          const body = await request.json()
          values.push(referenceValueResource('domains', body.data.attributes))
          return resourceAnswer(values.at(-1), null, created)
        }
      })
      const browser = createBrowser(server)

      const before = await browser.get(`${listAddress}/domains`)
      expect(before.$('.govuk-summary-card')).toHaveLength(1)

      await browser.get(`${listAddress}/domains/add`)
      await browser.post(`${listAddress}/domains/add`, validAnswers)
      const after = await browser.get(`${listAddress}/domains`)

      expect(
        after
          .$('.govuk-summary-card__title')
          .toArray()
          .map((title) => normalise(after.$(title).text()))
      ).toEqual(['Animal', 'Livestock Unit'])
    })

    test('Should drop the list from the cache every other page shares, so the new value shows there at once (UD11)', async () => {
      const calls = vi.fn(async () => ({
        body: { data: [referenceValueResource('domains', validAnswers)] },
        cacheControl: 'public, max-age=300'
      }))
      await getReferenceList({ get: calls }, 'domains')
      await getReferenceList({ get: calls }, 'domains')
      expect(calls).toHaveBeenCalledTimes(1)

      await add('domains', validAnswers)
      await getReferenceList({ get: calls }, 'domains')

      expect(calls).toHaveBeenCalledTimes(2)
    })

    test('Should drop only the list that changed from that cache', async () => {
      const calls = vi.fn(async () => ({
        body: { data: [referenceValueResource('domains', validAnswers)] },
        cacheControl: 'public, max-age=300'
      }))
      await getReferenceList({ get: calls }, 'domains')
      await getReferenceList({ get: calls }, 'categories')

      await add('domains', validAnswers)
      await getReferenceList({ get: calls }, 'domains')
      await getReferenceList({ get: calls }, 'categories')

      expect(calls).toHaveBeenCalledTimes(3)
    })

    test('Should keep the cached list when the value is refused', async () => {
      const calls = vi.fn(async () => ({
        body: { data: [referenceValueResource('domains', validAnswers)] },
        cacheControl: 'public, max-age=300'
      }))
      await getReferenceList({ get: calls }, 'domains')

      await add('domains', { ...validAnswers, name: '' })
      await getReferenceList({ get: calls }, 'domains')

      expect(calls).toHaveBeenCalledTimes(1)
    })
  })

  describe('A code typed in lower case is saved in capitals', () => {
    test.each([
      ['lower case', 'livestock_unit', 'LIVESTOCK_UNIT'],
      ['mixed case', 'Livestock-Unit1', 'LIVESTOCK-UNIT1'],
      ['capitals already', 'LIVESTOCK_UNIT', 'LIVESTOCK_UNIT'],
      ['digits only', '123', '123'],
      ['lower case with spaces around it', '  gb-eng  ', 'GB-ENG']
    ])('Should save a code typed in %s', async (_name, typed, saved) => {
      const { response } = await add('domains', {
        ...validAnswers,
        code: typed
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.data.attributes.code).toBe(saved)
    })

    test('Should check the code after the capitals, at 50 characters', async () => {
      const ok = await add('domains', {
        ...validAnswers,
        code: 'c'.repeat(maxCode)
      })
      expect(ok.response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.data.attributes.code).toBe('C'.repeat(maxCode))
    })

    test.each([
      ['a space', 'livestock unit'],
      ['a symbol', 'livestock!'],
      ['a full stop', 'live.stock'],
      ['a leading underscore', '_livestock'],
      ['a trailing hyphen', 'livestock-'],
      ['a doubled separator', 'livestock__unit'],
      ['an accented letter', 'élevage'],
      ['a letter that has more than one capital', 'straße'],
      ['a letter from another alphabet', 'ΩMEGA'],
      ['an invisible character', 'live\u200Bstock']
    ])(
      'Should refuse a code with %s, not repair it, and show it as typed',
      async (_name, typed) => {
        const { response, $ } = await add('domains', {
          ...validAnswers,
          code: typed
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[codeMessage, '#code']])
        expect($('#code').val()).toBe(typed)
        expect(postsTo('domains')).toHaveLength(0)
      }
    )
  })

  describe('Problems with the answers', () => {
    test.each([
      ['no code', { code: '' }, 'Enter a code', '#code'],
      ['a blank code', { code: '   ' }, 'Enter a code', '#code'],
      [
        'a code of 51 characters',
        { code: 'c'.repeat(maxCode + 1) },
        'Code must be 50 characters or fewer',
        '#code'
      ],
      ['no name', { name: '' }, 'Enter a name', '#name'],
      [
        'a name of 201 characters',
        { name: 'n'.repeat(maxName + 1) },
        'Name must be 200 characters or fewer',
        '#name'
      ],
      [
        'a description of 2,001 characters',
        { description: 'd'.repeat(maxDescription + 1) },
        'Description must be 2,000 characters or fewer',
        '#description'
      ]
    ])(
      'Should show the GOV.UK error pattern for %s, and send nothing to the API',
      async (_name, change, message, anchor) => {
        const { response, $ } = await add('domains', {
          ...validAnswers,
          ...change
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain('Error: Add a value to Domains')
        expect(normalise($('.govuk-error-summary__title').text())).toBe(
          'There is a problem'
        )
        expect(errorSummaryOf($)).toEqual([[message, anchor]])
        expect(normalise($(`${anchor}-error`).text())).toBe(`Error: ${message}`)
        expect(postsTo('domains')).toHaveLength(0)
      }
    )

    test.each([
      [
        'categories',
        'vocabularyReference',
        'www.example.gov.uk',
        addressMessage
      ],
      [
        'categories',
        'vocabularyReference',
        'ftp://example.gov.uk',
        addressMessage
      ],
      [
        'categories',
        'vocabularyReference',
        'javascript:alert(1)',
        addressMessage
      ],
      ['jurisdictions', 'reference', 'https://example gov.uk', addressMessage],
      [
        'jurisdictions',
        'reference',
        `https://example.gov.uk/${'a'.repeat(maxAddress)}`,
        'Address must be 2,048 characters or fewer'
      ],
      ['licences', 'reference', 'not an address', addressMessage],
      [
        'licences',
        'versionNumber',
        'v'.repeat(maxMember + 1),
        'Version must be 200 characters or fewer'
      ],
      [
        'distribution-formats',
        'mediaType',
        'm'.repeat(maxMember + 1),
        'Media type must be 200 characters or fewer'
      ]
    ])(
      'Should refuse %s with %s of "%.30s"',
      async (slug, member, value, message) => {
        const { response, $ } = await add(slug, {
          code: 'EXAMPLE',
          name: 'Example',
          [member]: value
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, `#${member}`]])
        expect(postsTo(slug)).toHaveLength(0)
      }
    )

    test.each([
      ['an https address', 'https://www.example.gov.uk/a'],
      ['an http address', 'http://www.example.gov.uk/a'],
      [
        'an address with a port and a query',
        'https://www.example.gov.uk:8443/a?b=c#d'
      ]
    ])('Should accept %s as a vocabulary address', async (_name, address) => {
      stubApi('categories', 'categories')
      const { response } = await add('categories', {
        ...validAnswers,
        vocabularyReference: address
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.data.attributes.vocabularyReference).toBe(address)
    })

    test('Should list every problem at once, in the order of the page, and keep the answers', async () => {
      const { response, $ } = await add('categories', {
        code: 'no good',
        name: '',
        description: 'd'.repeat(maxDescription + 1),
        vocabularyReference: 'nope'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($).map(([, href]) => href)).toEqual([
        '#code',
        '#name',
        '#description',
        '#vocabularyReference'
      ])
      expect($('#code').val()).toBe('no good')
      expect($('#vocabularyReference').val()).toBe('nope')
    })

    test('Should write the answers back as text, never as markup', async () => {
      const { response, $ } = await add('domains', {
        ...validAnswers,
        name: '',
        description: '<script>alert(1)</script>'
      })

      expect(response.payload).not.toContain('<script>alert(1)')
      expect($('#description').text()).toBe('<script>alert(1)</script>')
    })

    test('Should have no accessibility problems with errors', async () => {
      const { response } = await add('categories', {
        code: 'no good',
        name: '',
        vocabularyReference: 'nope'
      })

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Problems the API finds', () => {
    test.each(addableLists)(
      '%s: %s codes and names are unique',
      async (_story, slug, type, name, entity) => {
        const taken = (code, pointer) => ({
          status: '409',
          code,
          source: { pointer }
        })
        stubApi(slug, type, {
          [`POST /v1/${slug}`]: () => [
            JSON.stringify({
              errors: [
                taken('CODE_IN_USE', codePointer),
                taken('NAME_IN_USE', namePointer)
              ]
            }),
            {
              status: 409,
              headers: { 'content-type': 'application/vnd.api+json' }
            }
          ]
        })

        const { response, $ } = await add(slug, answersFor(slug))

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          ['A value with this code already exists', '#code'],
          ['A value with this name already exists', '#name']
        ])
        expect($('#code').val()).toBe('LIVESTOCK_UNIT')
        expect($('.govuk-notification-banner')).toHaveLength(0)
        expect(name).toBeDefined()
        expect(entity).toBeDefined()
      }
    )

    test.each([
      [
        'CODE_IN_USE',
        409,
        codePointer,
        'A value with this code already exists',
        '#code'
      ],
      [
        'NAME_IN_USE',
        409,
        namePointer,
        'A value with this name already exists',
        '#name'
      ],
      ['INVALID_FORMAT', 400, codePointer, codeMessage, '#code'],
      ['REQUIRED', 400, codePointer, 'Enter a code', '#code'],
      ['REQUIRED', 400, namePointer, 'Enter a name', '#name'],
      [
        'TOO_LONG',
        400,
        namePointer,
        'Name must be 200 characters or fewer',
        '#name'
      ],
      [
        'TOO_LONG',
        400,
        codePointer,
        'Code must be 50 characters or fewer',
        '#code'
      ],
      [
        'TOO_LONG',
        400,
        '/data/attributes/description',
        'Description must be 2,000 characters or fewer',
        '#description'
      ]
    ])(
      'Should show %s as a message on the field',
      async (code, status, pointer, message, anchor) => {
        stubApi('domains', 'domains', {
          'POST /v1/domains': () => fieldErrorAnswer(status, code, pointer)
        })

        const { response, $ } = await add('domains', validAnswers)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, anchor]])
      }
    )

    test.each([
      ['categories', 'vocabularyReference'],
      ['jurisdictions', 'reference'],
      ['licences', 'reference']
    ])('Should show INVALID_URI on the address of %s', async (slug, member) => {
      stubApi(slug, slug, {
        [`POST /v1/${slug}`]: () =>
          fieldErrorAnswer(400, 'INVALID_URI', `/data/attributes/${member}`)
      })

      const { response, $ } = await add(slug, {
        ...answersFor(slug),
        [member]: 'https://example.gov.uk'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([[addressMessage, `#${member}`]])
    })

    test.each(['API', 'EVENT_STREAM', 'FILE', 'DATABASE_VIEW'])(
      'S08: Delivery mechanisms are not Data Asset Types: should refuse %s, in capitals or lower case, with the message on the code',
      async (code) => {
        stubApi('data-asset-types', 'dataAssetTypes', {
          'POST /v1/data-asset-types': () =>
            fieldErrorAnswer(422, 'DELIVERY_MECHANISM_NOT_A_TYPE', codePointer)
        })

        const typed = code.toLowerCase()
        const { response, $ } = await add('data-asset-types', {
          code: typed,
          name: 'Delivery mechanism'
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[deliveryMechanismMessage, '#code']])
        expect(sent).toBeUndefined()
        expect(
          JSON.parse(await postsTo('data-asset-types')[0].clone().text()).data
            .attributes.code
        ).toBe(code)
        expect($('#code').val()).toBe(typed)
      }
    )

    test('Should have no accessibility problems with an error from the API', async () => {
      stubApi('domains', 'domains', {
        'POST /v1/domains': () =>
          fieldErrorAnswer(409, 'CODE_IN_USE', codePointer)
      })
      const { response } = await add('domains', validAnswers)

      await expectNoAccessibilityViolations(response.payload)
    })

    test.each([
      [
        'a code the UI never sends',
        () => fieldErrorAnswer(400, 'INVALID_DOCUMENT'),
        statusCodes.internalServerError
      ],
      [
        'the type of the list not matching (ID_MISMATCH)',
        () => fieldErrorAnswer(409, 'ID_MISMATCH', '/data/type'),
        statusCodes.internalServerError
      ],
      [
        'a field code for a member the page does not have',
        () => fieldErrorAnswer(409, 'NAME_IN_USE', '/data/attributes/other'),
        statusCodes.internalServerError
      ],
      [
        'the API failing',
        () => apiError(500, 'UNEXPECTED'),
        statusCodes.serviceUnavailable
      ],
      [
        'too many requests',
        () => apiError(429, 'TOO_MANY_REQUESTS'),
        statusCodes.tooManyRequests
      ]
    ])('Should show the problem page for %s', async (_name, answer, status) => {
      stubApi('domains', 'domains', { 'POST /v1/domains': answer })

      const { response, $ } = await add('domains', validAnswers)

      expect(response.statusCode).toBe(status)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('Should show "Page not found" when the API refuses the user', async () => {
      stubApi('domains', 'domains', {
        'POST /v1/domains': () => apiError(403, 'FORBIDDEN')
      })

      const { response, $ } = await add('domains', validAnswers)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })

    test('Should show the problem page when the API sends back something the UI cannot read', async () => {
      stubApi('domains', 'domains', {
        'POST /v1/domains': () =>
          resourceAnswer(
            { type: 'domains', id: 'X', attributes: {} },
            null,
            created
          )
      })

      const { response } = await add('domains', validAnswers)

      expect(response.statusCode).toBe(statusCodes.badGateway)
    })
  })

  describe('Form checks', () => {
    test.each([
      ['no CSRF token', null],
      ['a wrong CSRF token', 'not-the-token']
    ])(
      'Should refuse a POST with %s, and send nothing to the API',
      async (_name, crumb) => {
        const browser = createBrowser(server)
        await browser.get(`${listAddress}/domains/add`)

        const { response, $ } = await browser.post(
          `${listAddress}/domains/add`,
          validAnswers,
          { crumb }
        )

        expect(response.statusCode).toBe(statusCodes.forbidden)
        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(postsTo('domains')).toHaveLength(0)
      }
    )

    test.each([
      ['a field the page does not have', 'domains', { owner: 'someone' }],
      [
        "another list's field, the vocabulary address, on domains",
        'domains',
        { vocabularyReference: 'https://example.gov.uk' }
      ],
      [
        'a description, on licences, which have none',
        'licences',
        { description: 'Not on this page' }
      ],
      ['a media type, on licences', 'licences', { mediaType: 'text/csv' }]
    ])(
      'Should refuse %s, log a security event, and send nothing to the API',
      async (_name, slug, extra) => {
        const { response, $ } = await add(slug, {
          code: 'EXAMPLE',
          name: 'Example',
          ...extra
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(postsTo(slug)).toHaveLength(0)
        expect(logs.text()).toContain('form-refused')
        expect(logs.text()).not.toContain('someone')
      }
    )

    test('Should refuse a field that is sent twice', async () => {
      const { response } = await add('domains', {
        ...validAnswers,
        code: ['A', 'B']
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(postsTo('domains')).toHaveLength(0)
    })

    test('Should refuse a form that is not form data', async () => {
      const browser = createBrowser(server)
      const { jar } = browser
      await browser.get(`${listAddress}/domains/add`)

      const response = await server.inject({
        method: 'POST',
        url: `${listAddress}/domains/add`,
        auth: {
          strategy: 'session',
          credentials: {
            id: '11111111-1111-1111-1111-111111111111',
            accessToken: 'fake-access-token'
          }
        },
        headers: {
          'content-type': 'application/json',
          cookie: `crumb=${jar.crumb}; session=${jar.session}`
        },
        payload: JSON.stringify({ crumb: jar.crumb, ...validAnswers })
      })

      expect(response.statusCode).toBe(statusCodes.unsupportedMediaType)
      expect(postsTo('domains')).toHaveLength(0)
    })

    test('Should refuse a form that is too large', async () => {
      const { response } = await add('domains', {
        ...validAnswers,
        description: 'd'.repeat(20000)
      })

      expect(response.statusCode).toBe(payloadTooLarge)
      expect(postsTo('domains')).toHaveLength(0)
    })
  })

  describe('What is logged', () => {
    test('Should log one info line when a value is added, with the list and the code in capitals only', async () => {
      await add('domains', {
        ...validAnswers,
        code: 'livestock_unit',
        name: 'Distinctive Value Name'
      })

      const lines = savedLines(logs)
      expect(lines).toHaveLength(1)
      expect(lines[0].level).toBe('info')
      expect(lines[0].args[0]).toEqual({
        event: {
          kind: 'event',
          category: ['database'],
          type: ['change'],
          action: 'reference-value-added',
          outcome: 'success'
        },
        record: { list: 'domains', code: 'LIVESTOCK_UNIT' }
      })
      expect(logs.text()).not.toContain('Distinctive Value Name')
      expect(logs.text()).not.toContain(validAnswers.description)
    })

    test('Should log no save when an answer is wrong, the API refuses the value, or the form is changed', async () => {
      await add('domains', { ...validAnswers, name: '' })
      await add('domains', { ...validAnswers, owner: 'x' })
      stubApi('domains', 'domains', {
        'POST /v1/domains': () =>
          fieldErrorAnswer(409, 'CODE_IN_USE', codePointer)
      })
      await add('domains', validAnswers)

      expect(savedLines(logs)).toHaveLength(0)
    })

    test('Should log no answer when a value is saved, refused or fails', async () => {
      const secret = 'Distinctive Reference Value'
      await add('domains', { ...validAnswers, name: secret })
      await add('domains', { ...validAnswers, name: secret, owner: 'x' })
      stubApi('domains', 'domains', {
        'POST /v1/domains': () => apiError(500, 'UNEXPECTED')
      })
      await add('domains', { ...validAnswers, name: secret })

      expect(logs.entries.length).toBeGreaterThan(0)
      expect(logs.text()).not.toContain(secret)
    })
  })
})
