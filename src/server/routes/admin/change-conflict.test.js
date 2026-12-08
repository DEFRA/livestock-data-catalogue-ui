import { conflictErrors } from './change-conflict.js'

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
