import { openApi } from '#/test-helpers/openapi.js'
import {
  nameRule,
  organisationRule,
  personRule,
  registerApiFields,
  searchApiFields,
  searchTextPattern
} from './people-fields.js'

describe('People fields', () => {
  test('Should keep the rule for the words to search for that the pinned contract has, so the UI refuses what the API refuses and no more', () => {
    const contractPattern =
      openApi.components.schemas.SearchTextAttributes.properties.searchText
        .pattern

    expect(searchTextPattern.source).toBe(
      new RegExp(contractPattern, 'u').source
    )
    expect(searchTextPattern.flags).toBe('u')
  })

  test('Should read a name as the API does: trimmed, and in Unicode NFC', () => {
    const { value, error } = nameRule.validate('  Cafe\u0301  ')

    expect(error).toBeUndefined()
    expect(value).toBe('Café')
  })

  test.each([
    ['Jo', true],
    ['J', false],
    ['', false],
    ['a'.repeat(100), true],
    ['a'.repeat(101), false],
    ['Zoë Ó Briain', true],
    ["O'Neil-Smith Jr.", true],
    ['O’Neil', true],
    ['a<b', false],
    ['a;b', false],
    ['a_b', false]
  ])('Should accept the name %j: %s', (name, isAccepted) => {
    expect(nameRule.validate(name).error === undefined).toBe(isAccepted)
  })

  test('Should choose only from the people found, and the organisations offered', () => {
    expect(personRule(['a']).validate('a').error).toBeUndefined()
    expect(personRule(['a']).validate('b').error).toBeDefined()
    expect(organisationRule(['o']).validate('o').error).toBeUndefined()
    expect(organisationRule(['o']).validate('p').error).toBeDefined()
  })

  test('Should show the API errors about the name on the name', () => {
    expect(searchApiFields['/data/attributes/searchText'].id).toBe('name')
  })

  test('Should show "[Name] is already registered" on the person, and a problem with the organisation on the organisation', () => {
    const fields = registerApiFields('Example Person')

    expect(fields['/data/attributes/entraObjectId']).toEqual({
      id: 'entraObjectId',
      values: { name: 'Example Person' }
    })
    expect(fields['/data/relationships/organisation'].id).toBe('organisation')
    expect(fields['/data/relationships/organisation/data'].id).toBe(
      'organisation'
    )
  })
})
