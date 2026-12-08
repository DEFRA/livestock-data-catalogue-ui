import { checkForm, choiceRule, formField, textRule } from './form-checks.js'

const tooLong = 'Name must be 5 characters or fewer'
const required = 'Enter the name'
const chooseOne = 'Select one'

const rules = {
  name: textRule({
    isRequired: true,
    requiredMessage: required,
    max: 5,
    tooLongMessage: tooLong
  }),
  note: textRule({ max: 5, tooLongMessage: 'Note is too long' }),
  kind: choiceRule(['a', 'b'], chooseOne)
}
const order = ['name', 'note', 'kind']

describe('#formField', () => {
  test.each([
    ['text', 'Example'],
    ['empty text', '']
  ])('Should accept %s', (_name, value) => {
    expect(formField.validate(value).error).toBeUndefined()
  })

  test.each([
    ['a list', ['a', 'b']],
    ['a number', 1],
    ['an object', { a: 1 }]
  ])('Should refuse %s', (_name, value) => {
    expect(formField.validate(value).error).toBeDefined()
  })
})

describe('#checkForm', () => {
  test('Should give the answers trimmed when there is nothing wrong', () => {
    const { values, formErrors } = checkForm(
      rules,
      { name: '  ab  ', note: '  ', kind: 'a' },
      order
    )

    expect(formErrors).toBeNull()
    expect(values).toEqual({ name: 'ab', note: '', kind: 'a' })
  })

  test('Should make a browser line break (\\r\\n or \\r) a \\n before counting and keeping it', () => {
    const { values, formErrors } = checkForm(
      { note: textRule({ max: 7, tooLongMessage: 'Note is too long' }) },
      { note: 'a\r\nb\rc\nd' },
      ['note']
    )

    expect(formErrors).toBeNull()
    expect(values.note).toBe('a\nb\nc\nd')
  })

  test('Should accept an optional answer that was not sent', () => {
    const { formErrors } = checkForm(rules, { name: 'ab', kind: 'b' }, order)

    expect(formErrors).toBeNull()
  })

  test('Should give every problem at once, in the order of the page, with the answers as typed', () => {
    const payload = { name: '', note: 'too long', kind: 'c' }

    const { values, formErrors } = checkForm(rules, payload, order)

    expect(values).toBe(payload)
    expect(formErrors.errorSummary).toEqual([
      { text: required, href: '#name' },
      { text: 'Note is too long', href: '#note' },
      { text: chooseOne, href: '#kind' }
    ])
    expect(formErrors.fieldErrors).toEqual({
      name: { text: required },
      note: { text: 'Note is too long' },
      kind: { text: chooseOne }
    })
  })

  test.each([
    ['a name of only spaces', { name: '   ', kind: 'a' }, required],
    ['a name that was not sent', { kind: 'a' }, required],
    ['a name that is too long', { name: 'abcdef', kind: 'a' }, tooLong],
    ['no choice', { name: 'ab' }, chooseOne],
    ['an empty choice', { name: 'ab', kind: '' }, chooseOne],
    ['a choice nobody offered', { name: 'ab', kind: 'z' }, chooseOne]
  ])("Should say %s in the page's words", (_name, payload, message) => {
    const { formErrors } = checkForm(rules, payload, order)

    expect(formErrors.errorSummary.map(({ text }) => text)).toEqual([message])
  })

  test('Should allow nothing when the page offered nothing', () => {
    const { formErrors } = checkForm(
      { kind: choiceRule([], chooseOne) },
      { kind: 'a' },
      ['kind']
    )

    expect(formErrors.errorSummary.map(({ text }) => text)).toEqual([chooseOne])
  })

  test('Should count a trimmed answer of exactly the longest length as fine', () => {
    const { formErrors } = checkForm(
      rules,
      { name: '  abcde  ', kind: 'a' },
      order
    )

    expect(formErrors).toBeNull()
  })

  test('Should give one message for each field, the first problem found', () => {
    const { formErrors } = checkForm(
      {
        name: textRule({
          max: 1,
          tooLongMessage: tooLong
        }).pattern(/^x+$/)
      },
      { name: 'abc' },
      ['name']
    )

    expect(formErrors.errorSummary).toHaveLength(1)
    expect(formErrors.errorSummary[0].text).toBe(tooLong)
  })
})
