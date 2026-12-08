import {
  sectionForMember,
  sectionForPath,
  sections
} from './manage-sections.js'

describe('The sections of a data asset', () => {
  test('Should be 8 required sections and 2 optional ones, in the order of the task list', () => {
    expect(sections.map(({ title }) => title)).toEqual([
      'About the data asset',
      'Categories, keywords and jurisdictions',
      'Status and updates',
      'Access rights and provenance',
      'Dates and coverage',
      'Who is responsible',
      'Distributions',
      'Information asset',
      'Related resources',
      'Review'
    ])
    expect(sections.filter(({ isOptional }) => !isOptional)).toHaveLength(8)
    expect(
      sections.filter(({ isOptional }) => isOptional).map(({ title }) => title)
    ).toEqual(['Related resources', 'Review'])
  })

  test('Should be grouped as the plan has them', () => {
    expect(
      Object.fromEntries(sections.map(({ path, group }) => [path, group]))
    ).toEqual({
      about: 'Describe the data asset',
      classification: 'Describe the data asset',
      status: 'Describe the data asset',
      'access-and-provenance': 'Describe the data asset',
      dates: 'Describe the data asset',
      responsibility: 'Responsibility and access',
      distributions: 'Responsibility and access',
      'information-asset': 'Responsibility and access',
      'related-resources': 'Optional',
      review: 'Optional'
    })
  })

  test('Should have an address of its own each, as the plan has them', () => {
    expect(sections.map(({ path }) => path)).toEqual([
      'about',
      'classification',
      'status',
      'access-and-provenance',
      'dates',
      'responsibility',
      'distributions',
      'information-asset',
      'related-resources',
      'review'
    ])
  })

  test('Should be found by its address, and not when the address is not one', () => {
    expect(sectionForPath('dates').title).toBe('Dates and coverage')
    expect(sectionForPath('about/title')).toBeUndefined()
    expect(sectionForPath('constructor')).toBeUndefined()
  })
})

describe('#sectionForMember: the section each publication check belongs to (UI-PAGES.md section 3.3)', () => {
  test.each([
    ['dataAssetType', 'about'],
    ['domain', 'about'],
    ['metadataDate', 'about'],
    ['categories', 'classification'],
    ['keywords', 'classification'],
    ['jurisdictions', 'classification'],
    ['lifecycleState', 'status'],
    ['updateFrequency', 'status'],
    ['accessRightsDescription', 'access-and-provenance'],
    ['provenanceDescription', 'access-and-provenance'],
    ['creator', 'access-and-provenance'],
    ['creationDate', 'dates'],
    ['modificationDate', 'dates'],
    ['validFromDate', 'dates'],
    ['acceptanceDate', 'dates'],
    ['validToDate', 'dates'],
    ['coverageEndDate', 'dates'],
    ['nextReviewDate', 'review'],
    ['governanceAssignments', 'responsibility'],
    ['distributions', 'distributions'],
    [
      'distributions/00000000-0000-4000-8000-000000000601/distributionType',
      'distributions'
    ],
    [
      'distributions/00000000-0000-4000-8000-000000000601/accessMethod',
      'distributions'
    ],
    [
      'distributions/00000000-0000-4000-8000-000000000601/authenticationMethod',
      'distributions'
    ],
    [
      'distributions/00000000-0000-4000-8000-000000000601/distributionFormat',
      'distributions'
    ],
    [
      'distributions/00000000-0000-4000-8000-000000000601/licence',
      'distributions'
    ],
    [
      'distributions/00000000-0000-4000-8000-000000000601/accessReference',
      'distributions'
    ],
    ['informationAsset', 'information-asset']
  ])('Should put the check for %s in %s', (member, path) => {
    expect(sectionForMember(member)?.path).toBe(path)
  })

  test.each(['aNewMember', 'custodians', '', 'constructor/x'])(
    'Should know nothing of the member "%s", so the check is logged and shown by no section',
    (member) => {
      expect(sectionForMember(member)).toBeUndefined()
    }
  )
})
