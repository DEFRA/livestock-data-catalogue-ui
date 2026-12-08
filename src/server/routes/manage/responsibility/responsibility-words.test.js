import {
  chosenName,
  deprecatedRefusals,
  nameInSentence,
  ownerGapText
} from './responsibility-words.js'

/**
 * The words the pages about who is responsible share (UI-PAGES.md section
 * 5.6).
 */

describe('#nameInSentence', () => {
  const person = (name, status) => ({
    attributes: { name },
    meta: { directoryStatus: status }
  })

  test('Should give the name the directory gave, and the fallback when it could not', () => {
    expect(nameInSentence(person('Example Person', 'found'), 'them')).toBe(
      'Example Person'
    )
    expect(nameInSentence(person(null, 'unavailable'), 'them')).toBe('them')
    expect(nameInSentence(null, 'them')).toBe('them')
  })
})

describe('#chosenName', () => {
  const choices = { person: [{ value: 'p-1', text: 'Example Person' }] }

  test('Should give the name of the choice the user made', () => {
    expect(chosenName(choices, 'person', { person: 'p-1' })).toBe(
      'Example Person'
    )
  })

  test('Should say "This person" for a choice that was not offered, or a question that offered none', () => {
    expect(chosenName(choices, 'person', { person: 'p-2' })).toBe('This person')
    expect(chosenName({}, 'person', { person: 'p-1' })).toBe('This person')
  })
})

describe('The refusals of a deprecated data asset (BQ26)', () => {
  test('Should name the data owner in the refusal about the gap, and no one in the others', () => {
    const refusals = deprecatedRefusals('Example Owner')

    expect(Object.keys(refusals)).toEqual([
      'DEPRECATED_NEEDS_DATA_OWNER',
      'DEPRECATED_NEEDS_DATA_STEWARD',
      'DEPRECATED_DATA_OWNER_GAP'
    ])
    expect(refusals.DEPRECATED_DATA_OWNER_GAP.text).toBe(
      ownerGapText('Example Owner')
    )
    expect(ownerGapText('Example Owner')).toBe(
      'The new data owner must start the day after Example Owner stops, because catalogue users can still see this data asset'
    )
    expect(refusals.DEPRECATED_NEEDS_DATA_OWNER.text).toContain(
      'must have a data owner'
    )
    expect(refusals.DEPRECATED_NEEDS_DATA_STEWARD.text).toContain(
      'must have a data steward'
    )
  })
})
