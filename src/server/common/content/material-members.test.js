import { openApi } from '#/test-helpers/openapi.js'
import {
  isMaterialMember,
  materialityOf,
  materialMembers
} from './material-members.js'

function materialIn(schemaName) {
  return Object.entries(openApi.components.schemas[schemaName].properties)
    .filter(([, schema]) => schema['x-material'] === true)
    .map(([name]) => name)
}

describe('#materialMembers', () => {
  test("Should be the data asset's attributes and relationships marked x-material in the pinned contract, and no others", () => {
    const fromContract = [
      ...materialIn('DataAssetAttributes'),
      ...materialIn('DataAssetRelationships')
    ]

    expect([...materialMembers].sort()).toEqual(fromContract.sort())
  })

  test.each([
    ['titleName', true],
    ['description', true],
    ['validFromDate', true],
    ['categories', true],
    ['validToDate', false],
    ['versionNumber', false],
    ['reviewFrequencyMonthQuantity', false],
    ['deliveryGroup', false],
    ['organisation', false],
    ['somethingTheUiDoesNotKnow', false]
  ])('Should say whether %s is material: %s', (member, expected) => {
    expect(isMaterialMember(member)).toBe(expected)
  })
})

describe('#materialityOf', () => {
  test('Should say "all" when every answer on the page is material', () => {
    expect(materialityOf([['titleName'], ['dataAssetType']])).toBe('all')
  })

  test('Should count an answer as material when any member it saves is, as the valid dates do', () => {
    expect(materialityOf([['validFromDate', 'validToDate']])).toBe('all')
  })

  test('Should say "some" when only some answers are material', () => {
    expect(materialityOf([['titleName'], ['versionNumber'], ['domain']])).toBe(
      'some'
    )
  })

  test('Should say "none" when no answer is material, or the page has none', () => {
    expect(
      materialityOf([['versionNumber'], ['spatialCoverageDescription']])
    ).toBe('none')
    expect(materialityOf([])).toBe('none')
  })
})
