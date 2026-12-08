import {
  checkboxesFieldView,
  dateFieldView,
  formPageOf,
  radiosFieldView,
  textFieldView
} from './field-view.js'

const noErrors = {}

describe('#textFieldView', () => {
  const context = { values: { name: 'Example' }, fieldErrors: noErrors }

  test('Should draw a text input by default, with the label as a label, not the heading', () => {
    const { macro, params } = textFieldView(
      { id: 'name', label: 'Name', question: 'What is it?' },
      { ...context, isPageHeading: false }
    )

    expect(macro).toBe('input')
    expect(params).toMatchObject({
      id: 'name',
      name: 'name',
      value: 'Example',
      label: { text: 'Name', classes: 'govuk-label--m', isPageHeading: false }
    })
  })

  test('Should use the question as the heading of a page that asks one question', () => {
    const { params } = textFieldView(
      { id: 'name', label: 'Name', question: 'What is it?' },
      { ...context, isPageHeading: true }
    )

    expect(params.label).toEqual({
      text: 'What is it?',
      classes: 'govuk-label--l',
      isPageHeading: true
    })
  })

  test('Should add a width, the keyboard for numbers and a suffix when the field has them, and no spellcheck for an acronym', () => {
    const { params } = textFieldView(
      {
        id: 'name',
        question: 'q',
        classes: 'govuk-input--width-3',
        inputmode: 'numeric',
        suffix: 'months',
        hasSpellcheck: false
      },
      { ...context, isPageHeading: true }
    )

    expect(params).toMatchObject({
      classes: 'govuk-input--width-3',
      inputmode: 'numeric',
      suffix: { text: 'months' },
      spellcheck: false
    })
    expect(params).not.toHaveProperty('rows')
    expect(params).not.toHaveProperty('maxlength')
  })

  test('Should draw a textarea with its rows, and a character count with its limit', () => {
    const textarea = textFieldView(
      { id: 'name', question: 'q', control: 'textarea', rows: 8 },
      { ...context, isPageHeading: true }
    )
    const count = textFieldView(
      { id: 'name', question: 'q', control: 'characterCount', maxLength: 2000 },
      { ...context, isPageHeading: true }
    )

    expect(textarea.macro).toBe('textarea')
    expect(textarea.params.rows).toBe(8)
    expect(count.macro).toBe('characterCount')
    expect(count.params).toMatchObject({ maxlength: 2000, rows: 5 })
  })

  test('Should show a hint and an error message when there are some', () => {
    const { params } = textFieldView(
      { id: 'name', question: 'q', hint: 'A hint' },
      {
        values: {},
        fieldErrors: { name: { text: 'Enter a name' } },
        isPageHeading: true
      }
    )

    expect(params.hint).toEqual({ text: 'A hint' })
    expect(params.errorMessage).toEqual({
      text: 'Enter a name',
      classes: 'govuk-!-text-break-word'
    })
  })

  test('Should keep the classes an error message already has, and add the one that breaks a long word', () => {
    const { params } = textFieldView(
      { id: 'name', question: 'q' },
      {
        values: {},
        fieldErrors: { name: { text: 'Enter a name', classes: 'app-example' } },
        isPageHeading: true
      }
    )

    expect(params.errorMessage).toEqual({
      text: 'Enter a name',
      classes: 'app-example govuk-!-text-break-word'
    })
  })
})

describe('#radiosFieldView and #checkboxesFieldView', () => {
  const items = [{ value: 'A', text: 'Alpha' }]
  const field = { id: 'choice', question: 'Which?', label: 'Choice' }

  test.each([
    ['radios', radiosFieldView],
    ['checkboxes', checkboxesFieldView]
  ])(
    'Should draw %s with the question as the legend, and the choices',
    (macro, view) => {
      const result = view(field, items, {
        fieldErrors: noErrors,
        isPageHeading: true
      })

      expect(result.macro).toBe(macro)
      expect(result.params).toMatchObject({
        idPrefix: 'choice',
        name: 'choice',
        items,
        fieldset: {
          legend: {
            text: 'Which?',
            classes: 'govuk-fieldset__legend--l',
            isPageHeading: true
          }
        }
      })
    }
  )

  test.each([
    ['radios', radiosFieldView],
    ['checkboxes', checkboxesFieldView]
  ])(
    'Should break a long word in the legend of %s only when the field says it holds text someone supplied',
    (_macro, view) => {
      const context = { fieldErrors: noErrors, isPageHeading: true }

      const supplied = view({ ...field, hasUserText: true }, items, context)
      const written = view(field, items, context)

      expect(supplied.params.fieldset.legend.classes).toBe(
        'govuk-fieldset__legend--l app-break-anywhere'
      )
      expect(written.params.fieldset.legend.classes).toBe(
        'govuk-fieldset__legend--l'
      )
    }
  )

  test('Should use a smaller legend when the page has its own heading', () => {
    const { params } = checkboxesFieldView(field, items, {
      fieldErrors: { choice: { text: 'Select one' } },
      isPageHeading: false
    })

    expect(params.fieldset.legend).toMatchObject({
      text: 'Choice',
      classes: 'govuk-fieldset__legend--m'
    })
    expect(params.errorMessage).toEqual({
      text: 'Select one',
      classes: 'govuk-!-text-break-word'
    })
  })
})

describe('#dateFieldView (the Date input)', () => {
  const field = {
    id: 'creationDate',
    question: 'When?',
    hint: 'For example, 27 3 2024'
  }
  const values = {
    'creationDate-day': '5',
    'creationDate-month': '3',
    'creationDate-year': '2026'
  }

  test('Should draw 3 boxes named after the field, with the widths the pattern gives and the values typed', () => {
    const { macro, params } = dateFieldView(field, {
      values,
      fieldErrors: noErrors,
      isPageHeading: true,
      errorBoxes: []
    })

    expect(macro).toBe('dateInput')
    expect(params).toMatchObject({
      id: 'creationDate',
      namePrefix: 'creationDate',
      hint: { text: 'For example, 27 3 2024' }
    })
    expect(params.items).toEqual([
      { name: 'day', value: '5', classes: 'govuk-input--width-2' },
      { name: 'month', value: '3', classes: 'govuk-input--width-2' },
      { name: 'year', value: '2026', classes: 'govuk-input--width-4' }
    ])
  })

  test('Should mark only the boxes in error, and only when the field has an error', () => {
    const marked = dateFieldView(field, {
      values,
      fieldErrors: { creationDate: { text: 'Bad' } },
      isPageHeading: false,
      errorBoxes: ['month']
    })
    const unmarked = dateFieldView(field, {
      values,
      fieldErrors: noErrors,
      isPageHeading: false,
      errorBoxes: ['month']
    })

    expect(marked.params.items.map(({ classes }) => classes)).toEqual([
      'govuk-input--width-2',
      'govuk-input--width-2 govuk-input--error',
      'govuk-input--width-4'
    ])
    expect(marked.params.errorMessage).toEqual({
      text: 'Bad',
      classes: 'govuk-!-text-break-word'
    })
    expect(
      unmarked.params.items.some(({ classes }) => classes.includes('error'))
    ).toBe(false)
  })
})

describe('#formPageOf', () => {
  test('Should give the fields and no errors when there are none', () => {
    expect(formPageOf([{ macro: 'input' }], null)).toEqual({
      fields: [{ macro: 'input' }],
      errorSummary: [],
      errorSummaryTitle: undefined,
      hasErrors: false
    })
  })

  test('Should give the error summary, its title when it has one, and say the page has errors', () => {
    const page = formPageOf([], {
      errorSummary: [{ text: 'x', href: '#a' }],
      fieldErrors: {},
      summaryTitle: 'Someone else changed this'
    })

    expect(page).toMatchObject({
      errorSummary: [{ text: 'x', href: '#a' }],
      errorSummaryTitle: 'Someone else changed this',
      hasErrors: true
    })
  })
})
