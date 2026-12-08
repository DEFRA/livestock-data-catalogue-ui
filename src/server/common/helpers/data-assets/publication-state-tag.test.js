import * as globals from '#/config/nunjucks/globals/globals.js'
import {
  publicationStateClasses,
  publicationStates,
  publicationStateTag
} from './publication-state-tag.js'

describe('The publication state tags (interim decision of 8 December 2026)', () => {
  const names = new Map([
    ['DRAFT', 'Draft'],
    ['PUBLISHED', 'Published'],
    ['DEPRECATED', 'Deprecated'],
    ['RETIRED', 'Retired']
  ])

  test.each([
    ['DRAFT', 'Draft', 'govuk-tag--grey'],
    ['PUBLISHED', 'Published', 'govuk-tag--green'],
    ['DEPRECATED', 'Deprecated', 'govuk-tag--yellow'],
    ['RETIRED', 'Retired', 'govuk-tag--grey']
  ])(
    'Should show %s as %s in a GOV.UK colour, and never red',
    (code, text, classes) => {
      const tag = publicationStateTag(code, names)

      expect(tag).toEqual({ text, classes })
      expect(tag.classes).not.toContain('red')
      expect(publicationStateClasses(code)).toBe(classes)
    }
  )

  test('Should give a colour to every state', () => {
    for (const code of Object.values(publicationStates)) {
      expect(publicationStateClasses(code)).toMatch(/^govuk-tag--[a-z]+$/)
    }
  })

  test('Should say so when the name is not in the list, and never show the code', () => {
    expect(publicationStateTag('NEW_STATE', names)).toEqual({
      text: 'State not available',
      classes: 'govuk-tag--grey'
    })
    expect(publicationStateTag(null, names).text).toBe('State not available')
  })

  test('Should be what the templates ask for, so no template chooses a colour of its own', () => {
    expect(globals.publicationStateClasses).toBe(publicationStateClasses)
  })
})
