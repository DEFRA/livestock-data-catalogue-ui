import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { checkForm } from '#/server/common/helpers/forms/form-checks.js'
import { frequencyField, monthsText, readFrequency } from './frequency-field.js'
import { dateField } from './date-field.js'
import { choiceField } from './choice-field.js'
import {
  errorTargetOf,
  fieldKinds,
  kindOf,
  loadChoicesFor
} from './field-kinds.js'
import {
  keywordsField,
  keywordsIn,
  batchSize,
  maxKeywordLength,
  maxKeywords
} from './keywords-field.js'
import { textField } from './text-field.js'

/**
 * The kinds of question (see field-kinds.js), one by one, with fields written
 * as the definitions write them.
 */

const person = (id, name, status = 'found') => ({
  type: 'people',
  id,
  attributes: {
    name: status === 'found' ? name : null,
    emailAddressReference: status === 'found' ? `${id}@example.gov.uk` : null
  },
  relationships: {
    organisation: { data: { type: 'organisations', id: 'org-1' } }
  },
  meta: { directoryStatus: status }
})

/** Checks one answer the way a page does, with the field's own rule */
function check(kind, field, payload, choices) {
  return checkForm(
    { [field.id]: kind.rule(field, choices) },
    { [field.id]: kind.read(field, payload) },
    [field.id]
  )
}

describe('The text kind', () => {
  const field = {
    type: 'text',
    control: 'text',
    id: 'titleName',
    member: 'titleName',
    isRequired: true,
    maxLength: 10,
    messages: { REQUIRED: 'Enter a title', TOO_LONG: 'Title is too long' }
  }
  const optional = { ...field, isRequired: false }

  test('Should read the saved attribute, or an empty answer when there is none', () => {
    expect(
      textField.values(field, { data: { attributes: { titleName: 'A' } } })
    ).toEqual({ titleName: 'A' })
    expect(textField.values(field, { data: { attributes: {} } })).toEqual({
      titleName: ''
    })
  })

  test('Should trim, make line breaks \\n and refuse what is too long', () => {
    expect(check(textField, field, { titleName: ' a\r\nb ' }).values).toEqual({
      titleName: 'a\nb'
    })
    expect(
      check(textField, field, { titleName: 'x'.repeat(11) }).formErrors
        .fieldErrors.titleName.text
    ).toBe('Title is too long')
  })

  test('Should refuse a blank required answer, and send a blank optional one as null', () => {
    expect(
      check(textField, field, { titleName: '  ' }).formErrors.fieldErrors
        .titleName.text
    ).toBe('Enter a title')
    expect(
      check(textField, field, {}).formErrors.fieldErrors.titleName.text
    ).toBe('Enter a title')
    const { values } = check(textField, optional, { titleName: ' ' })
    expect(textField.document(optional, values.titleName)).toEqual({
      attributes: { titleName: null }
    })
    expect(textField.document(field, 'A')).toEqual({
      attributes: { titleName: 'A' }
    })
  })

  test('Should compare answers after trimming and normalising line breaks', () => {
    expect(textField.canonical(field, { titleName: ' a\r\nb ' })).toBe('a\nb')
    expect(textField.canonical(field, {})).toBe('')
    expect(textField.describe(field, {})).toEqual({})
    expect(textField.pointers(field)).toEqual(['/data/attributes/titleName'])
  })
})

describe('The choice kind', () => {
  const choices = [
    { value: 'A', text: 'Alpha', hint: 'The first' },
    { value: 'B', text: 'Beta' }
  ]
  const radios = {
    type: 'radios',
    id: 'domain',
    member: 'domain',
    list: 'domains',
    messages: { REQUIRED: 'Select the domain' }
  }
  const boxes = {
    ...radios,
    type: 'checkboxes',
    id: 'categories',
    member: 'categories',
    list: 'categories',
    messages: { REQUIRED: 'Select at least one category' }
  }
  const data = {
    relationships: {
      domain: { data: { type: 'domains', id: 'B' } },
      categories: {
        data: [
          { type: 'categories', id: 'A' },
          { type: 'categories', id: 'B' }
        ]
      }
    }
  }

  test('Should read the saved relationship, one code for radios and every code for checkboxes', () => {
    expect(choiceField.values(radios, { data })).toEqual({ domain: 'B' })
    expect(choiceField.values(boxes, { data })).toEqual({
      categories: ['A', 'B']
    })
    expect(choiceField.values(radios, { data: { relationships: {} } })).toEqual(
      { domain: '' }
    )
  })

  test('Should accept only what the page offered', () => {
    expect(check(choiceField, radios, { domain: 'A' }, choices).values).toEqual(
      { domain: 'A' }
    )
    for (const payload of [{}, { domain: '' }, { domain: 'C' }]) {
      expect(
        check(choiceField, radios, payload, choices).formErrors.fieldErrors
          .domain.text
      ).toBe('Select the domain')
    }
  })

  test('Should accept any of the boxes ticked, one or many, and refuse none or one not offered', () => {
    expect(
      check(choiceField, boxes, { categories: 'A' }, choices).values
    ).toEqual({ categories: ['A'] })
    expect(
      check(choiceField, boxes, { categories: ['A', 'B'] }, choices).values
    ).toEqual({ categories: ['A', 'B'] })
    for (const payload of [
      {},
      { categories: [] },
      { categories: ['A', 'C'] },
      { categories: '' }
    ]) {
      expect(
        check(choiceField, boxes, payload, choices).formErrors.fieldErrors
          .categories.text
      ).toBe('Select at least one category')
    }
  })

  test('Should send a to-one relationship as one linkage and a to-many as a list with each code once', () => {
    expect(choiceField.document(radios, 'A')).toEqual({
      relationships: { domain: { data: { type: 'domains', id: 'A' } } }
    })
    expect(choiceField.document(boxes, ['A', 'B', 'A'])).toEqual({
      relationships: {
        categories: {
          data: [
            { type: 'categories', id: 'A' },
            { type: 'categories', id: 'B' }
          ]
        }
      }
    })
  })

  test('Should show each choice with its hint, and the answer given ticked', () => {
    const view = choiceField.view(boxes, {
      values: { categories: ['B'] },
      fieldErrors: {},
      isPageHeading: true,
      choices
    })

    expect(view.macro).toBe('checkboxes')
    expect(view.params.items).toEqual([
      {
        value: 'A',
        text: 'Alpha',
        label: { classes: 'govuk-!-text-break-word' },
        hint: { text: 'The first', classes: 'app-break-anywhere' },
        checked: false
      },
      {
        value: 'B',
        text: 'Beta',
        label: { classes: 'govuk-!-text-break-word' },
        checked: true
      }
    ])
    expect(
      choiceField.view(radios, {
        values: { domain: 'A' },
        fieldErrors: {},
        isPageHeading: false,
        choices
      }).macro
    ).toBe('radios')
  })

  test('Should compare answers whatever the order, and name them for a message', () => {
    expect(choiceField.canonical(boxes, { categories: ['B', 'A'] })).toBe(
      choiceField.canonical(boxes, { categories: ['A', 'B'] })
    )
    expect(choiceField.canonical(radios, { domain: '' })).toBe('')
    expect(
      choiceField.describe(boxes, {
        values: { categories: ['A', 'Z'] },
        choices
      })
    ).toEqual({ label: 'Alpha, Z' })
    expect(
      choiceField.describe(radios, { values: { domain: '' }, choices })
    ).toEqual({ label: undefined })
  })

  test("Should name both the relationship and its data as where the API's errors are shown", () => {
    expect(choiceField.pointers(radios)).toEqual([
      '/data/relationships/domain',
      '/data/relationships/domain/data'
    ])
  })

  test('Should accept a form field of one code or a list of codes, never anything else', () => {
    const rule = choiceField.formRule(boxes).categories

    expect(rule.validate('A').value).toEqual(['A'])
    expect(rule.validate(['A', 'B']).error).toBeUndefined()
    expect(rule.validate({ a: 1 }).error).toBeDefined()
    expect(
      choiceField.formRule(radios).domain.validate(['A', 'B']).error
    ).toBeDefined()
  })
})

describe('Loading the choices', () => {
  beforeEach(() => {
    clearReferenceDataCache()
  })

  test('Should read a reference list, with the description as the hint', async () => {
    const client = {
      get: vi.fn(async () => ({
        body: {
          data: [
            {
              type: 'domains',
              id: 'ANIMAL',
              attributes: {
                code: 'ANIMAL',
                name: 'Animal',
                description: 'Animals'
              }
            },
            {
              type: 'domains',
              id: 'HOLDING',
              attributes: { code: 'HOLDING', name: 'Holding' }
            }
          ]
        },
        cacheControl: null
      }))
    }

    const lists = await loadChoicesFor(client, [
      { id: 'domain', type: 'radios', list: 'domains' },
      { id: 'titleName', type: 'text' }
    ])

    expect(lists).toEqual({
      domain: [
        { value: 'ANIMAL', text: 'Animal', hint: 'Animals' },
        { value: 'HOLDING', text: 'Holding' }
      ]
    })
    expect(client.get).toHaveBeenCalledTimes(1)
  })

  test('Should read every registered person, by name, with their organisation and email address as the hint (S03, UD24)', async () => {
    const client = {
      get: vi.fn(async (_path, { query }) => {
        const isFirstPage =
          new URLSearchParams(query).get('page[number]') === null
        return {
          body: {
            data: isFirstPage
              ? [
                  person('p-2', 'Zed Example'),
                  person('p-3', null, 'unavailable')
                ]
              : [person('p-1', 'Amy Example')],
            included: [
              {
                type: 'organisations',
                id: 'org-1',
                attributes: { name: 'Example Agency' }
              }
            ],
            links: {
              next: isFirstPage
                ? '/v1/people?page%5Bnumber%5D=2&page%5Bsize%5D=100'
                : null
            }
          }
        }
      })
    }

    const { creator } = await loadChoicesFor(client, [
      { id: 'creator', type: 'radios', list: 'people' }
    ])

    expect(client.get).toHaveBeenCalledTimes(2)
    expect(client.get.mock.calls[0][1].query).toMatchObject({
      include: 'organisation',
      'page[size]': 100
    })
    expect(creator).toEqual([
      {
        value: 'p-1',
        text: 'Amy Example',
        hint: 'Example Agency, p-1@example.gov.uk'
      },
      { value: 'p-3', text: 'Name not available', hint: 'Example Agency' },
      {
        value: 'p-2',
        text: 'Zed Example',
        hint: 'Example Agency, p-2@example.gov.uk'
      }
    ])
  })
})

describe('The date kind (UI-PAGES.md section 1)', () => {
  const field = {
    type: 'date',
    id: 'creationDate',
    member: 'creationDate',
    dateName: 'the date the data asset was created',
    isRequired: true
  }
  const optional = {
    ...field,
    id: 'validToDate',
    member: 'validToDate',
    isRequired: false
  }
  const boxes = (day, month, year) => ({
    'creationDate-day': day,
    'creationDate-month': month,
    'creationDate-year': year
  })

  test('Should have 3 boxes named after the field, which the form accepts as text', () => {
    expect(Object.keys(dateField.formRule(field))).toEqual([
      'creationDate-day',
      'creationDate-month',
      'creationDate-year'
    ])
  })

  test('Should show the saved date in its boxes, and nothing when there is none', () => {
    expect(
      dateField.values(field, {
        data: { attributes: { creationDate: '2026-03-05' } }
      })
    ).toEqual(boxes('5', '3', '2026'))
    expect(dateField.values(field, { data: { attributes: {} } })).toEqual(
      boxes('', '', '')
    )
  })

  test("Should give the date as a calendar date, or the page's messages", () => {
    expect(check(dateField, field, boxes('5', 'Mar', '2026')).values).toEqual({
      creationDate: '2026-03-05'
    })
    expect(
      check(dateField, field, boxes('', '', '')).formErrors.fieldErrors
        .creationDate.text
    ).toBe('Enter the date the data asset was created')
    expect(
      check(dateField, field, boxes('30', '2', '2025')).formErrors.fieldErrors
        .creationDate.text
    ).toBe('The date the data asset was created must be a real date')
    expect(
      check(dateField, field, boxes('1', '1', '25')).formErrors.fieldErrors
        .creationDate.text
    ).toBe('Year must include 4 numbers')
  })

  test('Should send a blank optional date as null, which removes it', () => {
    const payload = {
      'validToDate-day': '',
      'validToDate-month': '',
      'validToDate-year': ''
    }
    const { values } = check(dateField, optional, payload)

    expect(values).toEqual({ validToDate: '' })
    expect(dateField.document(optional, values.validToDate)).toEqual({
      attributes: { validToDate: null }
    })
    expect(dateField.document(field, '2026-03-05')).toEqual({
      attributes: { creationDate: '2026-03-05' }
    })
  })

  test('Should mark only the boxes at fault, and every box when the API found the problem', () => {
    const view = (values) =>
      dateField
        .view(field, {
          values,
          fieldErrors: { creationDate: { text: 'x' } },
          isPageHeading: true
        })
        .params.items.map(({ classes }) => classes.includes('error'))

    expect(view(boxes('', '3', '2026'))).toEqual([true, false, false])
    expect(view(boxes('1', '3', '26'))).toEqual([false, false, true])
    expect(view(boxes('5', '3', '2026'))).toEqual([true, true, true])
    expect(view(boxes('', '', ''))).toEqual([true, true, true])
  })

  test('Should link the error summary to the first box at fault', () => {
    expect(errorTargetOf(field, boxes('', '3', '2026'))).toBe(
      '#creationDate-day'
    )
    expect(errorTargetOf(field, boxes('5', '', '2026'))).toBe(
      '#creationDate-month'
    )
    expect(errorTargetOf(field, boxes('5', '3', '2026'))).toBe(
      '#creationDate-day'
    )
  })

  test('Should compare the date typed with the date saved, and name it as the pages show dates', () => {
    expect(dateField.canonical(field, boxes('5', 'March', '2026'))).toBe(
      '2026-03-05'
    )
    expect(dateField.canonical(field, boxes('', '', ''))).toBe('')
    expect(dateField.canonical(field, boxes('5', '', '2026'))).toBe('5  2026')
    expect(
      dateField.describe(field, { values: boxes('5', '3', '2026') })
    ).toEqual({ label: '5 March 2026' })
    expect(dateField.describe(field, { values: boxes('', '', '') })).toEqual({
      label: undefined
    })
    expect(dateField.pointers(field)).toEqual(['/data/attributes/creationDate'])
  })
})

describe('The review frequency kind (UI-PAGES.md sections 1 and 5.5, MNT-AC-045, MNT-AC-046)', () => {
  const field = {
    type: 'frequency',
    id: 'reviewFrequencyMonthQuantity',
    member: 'reviewFrequencyMonthQuantity',
    messages: { NOT_A_WHOLE_NUMBER: 'Enter a whole number of months' }
  }

  test.each([
    ['12', 12],
    [' 12 ', 12],
    ['1,2', 12],
    ['1 2', 12],
    ['12 months', 12],
    ['12months', 12],
    ['12 Months', 12],
    ['1 month', 1],
    ['0', 0],
    ['120', 120],
    ['000012', 12],
    ['0000', 0]
  ])(
    'Should read "%s" as %s, ignoring spaces, commas and a typed unit',
    (answer, months) => {
      expect(readFrequency(answer)).toEqual({ status: 'valid', months })
    }
  )

  test.each(['', '  ', ',', 'months', ' month '])(
    'Should read "%s" as no answer, which removes the old one',
    (answer) => {
      expect(readFrequency(answer)).toEqual({ status: 'blank' })
    }
  )

  test.each([
    '121',
    '1,200',
    '1234567890',
    '000121',
    '99999999999999999999999999999999'
  ])(
    'Should read "%s" as over the most the API allows, however long the number',
    (answer) => {
      expect(readFrequency(answer)).toEqual({ status: 'tooHigh' })
    }
  )

  test.each(['1.5', '-1', 'twelve', '12 weeks', '1e3', '12 x'])(
    'Should refuse "%s" as not a whole number of months',
    (answer) => {
      expect(readFrequency(answer)).toEqual({ status: 'invalid' })
    }
  )

  test('Should give the months as text to send as a number, or nothing, which removes it', () => {
    expect(
      check(frequencyField, field, { [field.id]: '12 months' }).values
    ).toEqual({ [field.id]: '12' })
    expect(check(frequencyField, field, { [field.id]: '' }).values).toEqual({
      [field.id]: ''
    })
    // A form with no such field, which a browser never sends, is no answer
    expect(check(frequencyField, field, {}).values).toEqual({
      [field.id]: ''
    })
    expect(frequencyField.describe(field, { values: {} })).toEqual({
      label: undefined
    })
    expect(frequencyField.document(field, '')).toEqual({
      attributes: { reviewFrequencyMonthQuantity: null }
    })
    expect(frequencyField.document(field, '12')).toEqual({
      attributes: { reviewFrequencyMonthQuantity: 12 }
    })
    expect(
      check(frequencyField, field, { [field.id]: '1.5' }).formErrors
        .fieldErrors[field.id].text
    ).toBe('Enter a whole number of months')
  })

  test('Should show the saved number, and say it as months for a message', () => {
    expect(
      frequencyField.values(field, {
        data: { attributes: { [field.member]: 24 } }
      })
    ).toEqual({ [field.id]: '24' })
    expect(frequencyField.values(field, { data: { attributes: {} } })).toEqual({
      [field.id]: ''
    })
    expect(monthsText(1)).toBe('1 month')
    expect(monthsText(24)).toBe('24 months')
    expect(
      frequencyField.describe(field, { values: { [field.id]: '1' } })
    ).toEqual({ label: '1 month' })
    expect(
      frequencyField.describe(field, { values: { [field.id]: '' } })
    ).toEqual({ label: undefined })
    expect(frequencyField.canonical(field, { [field.id]: '1,2 months' })).toBe(
      '12'
    )
    expect(frequencyField.canonical(field, { [field.id]: 'x' })).toBe('')
    expect(frequencyField.canonical(field, {})).toBe('')
  })
})

describe('The keywords kind (UI-PAGES.md section 5.5, S14, REG-AC-046)', () => {
  const field = {
    type: 'keywords',
    id: 'keywords',
    member: 'keywords',
    messages: {
      none: 'Enter at least one keyword',
      tooLong: 'Each keyword must be 200 characters or fewer',
      tooMany: 'Enter 30 keywords or fewer',
      tooMuch: 'Enter 30 keywords or fewer, each 200 characters or fewer'
    }
  }
  const messageOf = (answer) =>
    check(keywordsField, field, { keywords: answer }).formErrors?.fieldErrors
      .keywords.text

  test('Should take a keyword from each line, leaving out blank lines and a repeat in any case', () => {
    expect(keywordsIn('cattle\r\n\r\n  Sheep \nCATTLE\rgoats\n')).toEqual([
      'cattle',
      'Sheep',
      'goats'
    ])
    expect(keywordsIn('')).toEqual([])
  })

  test('Should give the keywords typed, and refuse none, one too long, more than 30 and far too much', () => {
    expect(check(keywordsField, field, { keywords: 'a\r\nb' }).values).toEqual({
      keywords: ['a', 'b']
    })
    expect(messageOf('')).toBe('Enter at least one keyword')
    expect(
      check(keywordsField, field, {}).formErrors.fieldErrors.keywords.text
    ).toBe('Enter at least one keyword')
    expect(messageOf(' \r\n ')).toBe('Enter at least one keyword')
    expect(messageOf('x'.repeat(maxKeywordLength + 1))).toBe(
      'Each keyword must be 200 characters or fewer'
    )
    expect(
      check(keywordsField, field, { keywords: 'x'.repeat(maxKeywordLength) })
        .formErrors
    ).toBeNull()
    const thirty = Array.from({ length: maxKeywords }, (_, i) => `k${i}`)
    expect(
      check(keywordsField, field, { keywords: thirty.join('\r\n') }).formErrors
    ).toBeNull()
    expect(messageOf([...thirty, 'one more'].join('\n'))).toBe(
      'Enter 30 keywords or fewer'
    )
    // 30 keywords of 200 characters, each on its own line, is 6,060 characters
    const longest = Array.from({ length: maxKeywords }, () =>
      'x'.repeat(maxKeywordLength)
    )
    expect(
      check(keywordsField, field, { keywords: longest.join('\r\n') }).formErrors
    ).toBeNull()
    expect(messageOf(`${longest.join('\r\n')}\r\n`.padEnd(6062, ' '))).toBe(
      'Enter 30 keywords or fewer, each 200 characters or fewer'
    )
  })

  test('Should refuse a huge answer before splitting it into lines', () => {
    const split = vi.spyOn(String.prototype, 'split')

    expect(messageOf('a\n'.repeat(10000))).toBe(
      'Enter 30 keywords or fewer, each 200 characters or fewer'
    )
    expect(split).not.toHaveBeenCalled()
    split.mockRestore()
  })

  describe('Finding or adding the keywords', () => {
    const noKeywords = { data: { relationships: {} }, included: new Map() }
    let inFlight
    let mostInFlight

    function fakeClient(idOf = (name) => `id-for-${name}`) {
      return {
        post: vi.fn(async (_path, { body }) => {
          inFlight += 1
          mostInFlight = Math.max(mostInFlight, inFlight)
          await new Promise((resolve) => setTimeout(resolve, 2))
          inFlight -= 1
          return {
            body: {
              data: { type: 'keywords', id: idOf(body.data.attributes.name) }
            }
          }
        })
      }
    }

    beforeEach(() => {
      inFlight = 0
      mostInFlight = 0
    })

    test('Should add each new keyword in English, and give the IDs in the order of the lines', async () => {
      const client = fakeClient()

      const ids = await keywordsField.prepare(field, ['a', 'b', 'c'], {
        client,
        ...noKeywords
      })

      expect(ids).toEqual(['id-for-a', 'id-for-b', 'id-for-c'])
      expect(client.post).toHaveBeenCalledWith(
        '/v1/keywords',
        expect.objectContaining({
          body: { data: { type: 'keywords', attributes: { name: 'a' } } }
        })
      )
      expect(JSON.stringify(client.post.mock.calls)).not.toContain(
        'languageCode'
      )
    })

    test('Should ask for a few at a time, one batch after another, never all at once', async () => {
      const names = Array.from({ length: 12 }, (_, index) => `k${index}`)
      const client = fakeClient()

      const ids = await keywordsField.prepare(field, names, {
        client,
        ...noKeywords
      })

      expect(batchSize).toBe(5)
      expect(client.post).toHaveBeenCalledTimes(12)
      expect(mostInFlight).toBe(batchSize)
      expect(ids).toEqual(names.map((name) => `id-for-${name}`))
    })

    test('Should keep the ID of a keyword the data asset already has, by name and ignoring case, and add only the new ones', async () => {
      const data = {
        relationships: {
          keywords: {
            data: [
              { type: 'keywords', id: 'existing-1' },
              { type: 'keywords', id: 'existing-2' },
              { type: 'keywords', id: 'existing-3' }
            ]
          }
        }
      }
      const included = new Map([
        [
          'keywords:existing-1',
          { type: 'keywords', id: 'existing-1', attributes: { name: 'Cattle' } }
        ],
        [
          'keywords:existing-2',
          { type: 'keywords', id: 'existing-2', attributes: { name: 'Sheep' } }
        ]
        // existing-3 is not included, so it has no name to match
      ])
      const client = fakeClient()

      const ids = await keywordsField.prepare(
        field,
        ['cattle', 'goats', 'SHEEP'],
        { client, data, included }
      )

      expect(ids).toEqual(['existing-1', 'id-for-goats', 'existing-2'])
      expect(client.post).toHaveBeenCalledTimes(1)
      expect(client.post.mock.calls[0][1].body.data.attributes.name).toBe(
        'goats'
      )
    })

    test('Should send nothing to the keyword list when every keyword is one the data asset has', async () => {
      const data = {
        relationships: {
          keywords: { data: [{ type: 'keywords', id: 'existing-1' }] }
        }
      }
      const included = new Map([
        [
          'keywords:existing-1',
          { type: 'keywords', id: 'existing-1', attributes: { name: 'Cattle' } }
        ]
      ])
      const client = fakeClient()

      const ids = await keywordsField.prepare(field, ['CATTLE'], {
        client,
        data,
        included
      })

      expect(ids).toEqual(['existing-1'])
      expect(client.post).not.toHaveBeenCalled()
    })

    test('Should give each ID once, when the list says two names are one keyword', async () => {
      const client = fakeClient(() => 'the-same-keyword')

      const ids = await keywordsField.prepare(field, ['cat', 'kitty'], {
        client,
        ...noKeywords
      })

      expect(ids).toEqual(['the-same-keyword'])
    })
  })

  test('Should save the list of IDs as the keywords relationship', () => {
    expect(keywordsField.document(field, ['id-1', 'id-2'])).toEqual({
      relationships: {
        keywords: {
          data: [
            { type: 'keywords', id: 'id-1' },
            { type: 'keywords', id: 'id-2' }
          ]
        }
      }
    })
  })

  test('Should show the saved keywords one on each line, and name them with those in another language marked (WCAG 3.1.2)', () => {
    const data = {
      relationships: {
        keywords: {
          data: [
            { type: 'keywords', id: 'k1' },
            { type: 'keywords', id: 'k2' }
          ]
        }
      }
    }
    const included = new Map([
      [
        'keywords:k1',
        {
          type: 'keywords',
          id: 'k1',
          attributes: { name: 'Cattle', languageCode: 'en' }
        }
      ],
      [
        'keywords:k2',
        {
          type: 'keywords',
          id: 'k2',
          attributes: { name: '<b>gwartheg</b>', languageCode: 'cy' }
        }
      ]
    ])

    expect(keywordsField.values(field, { data, included })).toEqual({
      keywords: 'Cattle\n<b>gwartheg</b>'
    })
    expect(keywordsField.describe(field, { data, included })).toEqual({
      label: 'Cattle, <b>gwartheg</b>',
      html: 'Cattle, <span lang="cy">&lt;b&gt;gwartheg&lt;/b&gt;</span>'
    })
    expect(
      keywordsField.describe(field, {
        data: { relationships: {} },
        included: new Map()
      })
    ).toEqual({ label: undefined, html: '' })
  })

  test("Should write a lang only for a language tag of the right shape, and not for the page's own language or for anything else", () => {
    const keyword = (id, languageCode) => [
      `keywords:${id}`,
      {
        type: 'keywords',
        id,
        attributes: { name: `name-${id}`, languageCode }
      }
    ]
    const data = {
      relationships: {
        keywords: {
          data: ['a', 'b', 'c', 'd'].map((id) => ({ type: 'keywords', id }))
        }
      }
    }
    const included = new Map([
      keyword('a', 'cy'),
      keyword('b', 'en'),
      keyword('c', '"><script>alert(1)</script>'),
      keyword('d', 'zh-Hant-TW')
    ])

    const { html } = keywordsField.describe(field, { data, included })

    expect(html).toBe(
      '<span lang="cy">name-a</span>, name-b, name-c, <span lang="zh-Hant-TW">name-d</span>'
    )
  })

  test('Should compare keywords by what they are, not their order or case', () => {
    expect(keywordsField.canonical(field, { keywords: 'Sheep\ncattle' })).toBe(
      keywordsField.canonical(field, { keywords: 'CATTLE\r\nsheep\r\n' })
    )
    expect(keywordsField.canonical(field, {})).toBe('')
    expect(keywordsField.pointers(field)).toContain(
      '/data/relationships/keywords/data'
    )
  })
})

describe('The registry of kinds', () => {
  test('Should give each type of question its kind', () => {
    expect(Object.keys(fieldKinds).sort()).toEqual([
      'address',
      'bytes',
      'checkboxes',
      'date',
      'frequency',
      'keywords',
      'radios',
      'searched',
      'text',
      'yesNo'
    ])
    expect(kindOf({ type: 'date' })).toBe(dateField)
  })

  test('Should link the error summary to the field itself unless the kind says otherwise', () => {
    expect(errorTargetOf({ type: 'text', id: 'titleName' }, {})).toBe(
      '#titleName'
    )
  })
})
