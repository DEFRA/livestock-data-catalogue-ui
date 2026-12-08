import { conflictErrors, conflictErrorsForFields } from './change-conflict.js'

const title = 'Someone else changed this record after you opened this page'
const checkAgain = 'Check your answer, then save it again'
const field = { id: 'name' }

describe('#conflictErrors', () => {
  test('Should say what the saved value is now, on the field and in the summary, with the title it is given', () => {
    const errors = conflictErrors({
      field,
      answer: 'Mine',
      saved: 'Theirs',
      title
    })

    expect(errors).toEqual({
      summaryTitle: title,
      errorSummary: [
        {
          text: `Someone else changed this to Theirs. ${checkAgain}`,
          href: '#name'
        }
      ],
      fieldErrors: {
        name: { text: `Someone else changed this to Theirs. ${checkAgain}` }
      }
    })
  })

  test('Should name a saved choice by the label it is given, not by its code', () => {
    const { fieldErrors } = conflictErrors({
      field,
      answer: 'A',
      saved: 'CODE',
      savedLabel: 'Example Label',
      title
    })

    expect(fieldErrors.name.text).toBe(
      `Someone else changed this to Example Label. ${checkAgain}`
    )
  })

  test('Should say it was removed when nothing is saved now', () => {
    const { fieldErrors } = conflictErrors({
      field,
      answer: 'Mine',
      saved: '',
      title
    })

    expect(fieldErrors.name.text).toBe(
      `Someone else removed this. ${checkAgain}`
    )
  })

  test('Should link to the field with no message on it when the saved value is the same', () => {
    const errors = conflictErrors({
      field,
      answer: ' Same ',
      saved: 'Same',
      title
    })

    expect(errors.errorSummary).toEqual([{ text: checkAgain, href: '#name' }])
    expect(errors.fieldErrors).toEqual({})
  })

  test('Should cut a long saved value', () => {
    const { fieldErrors } = conflictErrors({
      field,
      answer: 'Mine',
      saved: `${'word '.repeat(100)}end`,
      title
    })

    expect(fieldErrors.name.text.length).toBeLessThan(300)
  })
})

describe('#conflictErrorsForFields', () => {
  const fields = [
    { id: 'from', answer: '1 2 2026', saved: '1 2 2026' },
    { id: 'to', answer: '3 4 2026', saved: '5 6 2026', savedLabel: '5 June' },
    { id: 'end', answer: 'Mine', saved: '' }
  ]

  test('Should message and link only the fields that differ, in the order of the page', () => {
    const errors = conflictErrorsForFields({ fields, title })

    expect(errors.summaryTitle).toBe(title)
    expect(errors.errorSummary).toEqual([
      {
        text: `Someone else changed this to 5 June. ${checkAgain}`,
        href: '#to'
      },
      { text: `Someone else removed this. ${checkAgain}`, href: '#end' }
    ])
    expect(Object.keys(errors.fieldErrors)).toEqual(['to', 'end'])
  })

  test('Should link to the first field with no message when none differs', () => {
    const errors = conflictErrorsForFields({
      fields: [fields[0], { id: 'other', answer: 'A', saved: 'A' }],
      title
    })

    expect(errors.errorSummary).toEqual([{ text: checkAgain, href: '#from' }])
    expect(errors.fieldErrors).toEqual({})
  })

  test('Should add the saved answer with its markup when the caller gives it, and keep the text too', () => {
    const { fieldErrors, errorSummary } = conflictErrorsForFields({
      fields: [
        {
          id: 'keywords',
          answer: 'cattle',
          saved: 'gwartheg',
          savedLabel: 'gwartheg',
          savedHtml: '<span lang="cy">gwartheg</span>'
        }
      ],
      title
    })

    expect(fieldErrors.keywords).toEqual({
      text: `Someone else changed this to gwartheg. ${checkAgain}`,
      html: `Someone else changed this to <span lang="cy">gwartheg</span>. ${checkAgain}`
    })
    expect(errorSummary[0].html).toBe(fieldErrors.keywords.html)
  })

  test('Should say removed, not name an empty answer, when the markup is given for nothing', () => {
    const { fieldErrors } = conflictErrorsForFields({
      fields: [{ id: 'keywords', answer: 'a', saved: '', savedHtml: '' }],
      title
    })

    expect(fieldErrors.keywords).toEqual({
      text: `Someone else removed this. ${checkAgain}`
    })
  })
})
