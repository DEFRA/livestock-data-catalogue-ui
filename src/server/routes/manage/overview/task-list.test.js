import { taskStatuses, workOutTaskStatuses } from './task-list.js'

const completed = taskStatuses.completed
const inProgress = taskStatuses.inProgress
const notStarted = taskStatuses.notStarted

function dataAsset({ attributes = {}, relationships = {} } = {}) {
  return {
    id: 'DA11111',
    attributes: { titleName: 'Example', description: 'Example', ...attributes },
    relationships
  }
}

function to(type, id) {
  return { data: { type, id } }
}

function many(type, ...ids) {
  return { data: ids.map((id) => ({ type, id })) }
}

function check(member, code = 'ATTRIBUTE_OUTSTANDING') {
  return { code, member }
}

function statusesOf(data, checks = []) {
  return Object.fromEntries(workOutTaskStatuses(data, checks).statuses)
}

describe('#workOutTaskStatuses (UI-PAGES.md section 5.3, UD20)', () => {
  test('Should complete every required section, and not start the optional ones, when no check is outstanding on a data asset with nothing optional', () => {
    const result = workOutTaskStatuses(dataAsset(), [])

    expect(Object.fromEntries(result.statuses)).toEqual({
      about: completed,
      classification: completed,
      status: completed,
      'access-and-provenance': completed,
      dates: completed,
      responsibility: completed,
      distributions: completed,
      'information-asset': completed,
      'related-resources': notStarted,
      review: notStarted
    })
    expect(result.requiredCount).toBe(8)
    expect(result.completedCount).toBe(8)
    expect(result.unrecognised).toEqual([])
  })

  test('Should say Not yet started for a section with checks outstanding and no answers, In progress with some', () => {
    const statuses = statusesOf(
      dataAsset({
        attributes: { accessRightsDescription: 'An answer' },
        relationships: { categories: many('categories', 'MOVEMENT') }
      }),
      [
        check('provenanceDescription'),
        check('creator'),
        check('keywords', 'KEYWORD_REQUIRED'),
        check('lifecycleState')
      ]
    )

    expect(statuses['access-and-provenance']).toBe(inProgress)
    expect(statuses.classification).toBe(inProgress)
    expect(statuses.status).toBe(notStarted)
  })

  test('Should always have About started, because a data asset has its title from the start', () => {
    expect(
      statusesOf(dataAsset(), [check('dataAssetType'), check('domain')]).about
    ).toBe(inProgress)
  })

  test.each([
    ['a type', { dataAssetType: to('dataAssetTypes', 'MASTER_DATA') }, 'about'],
    [
      'categories',
      { categories: many('categories', 'MOVEMENT') },
      'classification'
    ],
    [
      'a lifecycle state',
      { lifecycleState: to('dataAssetLifecycleStates', 'ACTIVE') },
      'status'
    ],
    ['a creator', { creator: to('people', 'p') }, 'access-and-provenance'],
    [
      'a governance assignment',
      { governanceAssignments: many('a', 'x') },
      'responsibility'
    ],
    [
      'a delivery group',
      { deliveryGroup: to('deliveryGroups', 'g') },
      'responsibility'
    ],
    [
      'a custodian',
      { custodians: many('dataAssetCustodians', 'c') },
      'responsibility'
    ],
    [
      'a distribution',
      { distributions: many('distributions', 'd') },
      'distributions'
    ],
    [
      'an information asset',
      { informationAsset: to('informationAssets', 'i') },
      'information-asset'
    ]
  ])('Should count %s as starting %s', (_what, relationships, path) => {
    const member = {
      about: 'domain',
      classification: 'jurisdictions',
      status: 'updateFrequency',
      'access-and-provenance': 'provenanceDescription',
      responsibility: 'governanceAssignments',
      distributions: 'distributions',
      'information-asset': 'informationAsset'
    }[path]

    expect(
      statusesOf(dataAsset({ relationships }), [check(member)])[path]
    ).toBe(inProgress)
  })

  test.each([
    ['a creation date', { creationDate: '2026-01-01' }],
    ['an area', { spatialCoverageDescription: 'England' }],
    ['a coverage start', { coverageStartDate: '2026-01-01' }],
    ['a valid-to date', { validToDate: '2030-01-01' }]
  ])('Should count %s as starting the dates', (_what, attributes) => {
    expect(
      statusesOf(dataAsset({ attributes }), [check('validFromDate')]).dates
    ).toBe(inProgress)
  })

  test('Should not count an empty answer, a null, or an empty list as an answer', () => {
    const statuses = statusesOf(
      dataAsset({
        attributes: {
          accessRightsDescription: '',
          provenanceDescription: null
        },
        relationships: {
          categories: many('categories'),
          creator: { data: null }
        }
      }),
      [check('creator'), check('categories', 'CATEGORY_REQUIRED')]
    )

    expect(statuses['access-and-provenance']).toBe(notStarted)
    expect(statuses.classification).toBe(notStarted)
  })

  test('Should complete an optional section that has anything in it', () => {
    const statuses = statusesOf(
      dataAsset({
        attributes: { lastReviewedDate: '2026-11-01' },
        relationships: {
          dataAssetRelationships: many('dataAssetRelationships', 'r')
        }
      })
    )

    expect(statuses.review).toBe(completed)
    expect(statuses['related-resources']).toBe(completed)
  })

  test('Should not count the review frequency, which every data asset has from the start, as a review', () => {
    expect(
      statusesOf(
        dataAsset({ attributes: { reviewFrequencyMonthQuantity: 12 } })
      ).review
    ).toBe(notStarted)
  })

  test('Should keep an optional section in progress, not complete, while its dates conflict', () => {
    expect(
      statusesOf(dataAsset({ attributes: { nextReviewDate: '2026-01-01' } }), [
        check('nextReviewDate', 'DATES_CONFLICT')
      ]).review
    ).toBe(inProgress)
  })

  test('Should count the completed required sections, and not the optional ones', () => {
    const result = workOutTaskStatuses(
      dataAsset({ attributes: { lastReviewedDate: '2026-11-01' } }),
      [
        check('creator'),
        check('creationDate'),
        check('distributions', 'DISTRIBUTION_REQUIRED')
      ]
    )

    expect(result.requiredCount).toBe(8)
    expect(result.completedCount).toBe(5)
  })

  test('Should put a check about a distribution in Distributions, however many there are', () => {
    const statuses = statusesOf(
      dataAsset({
        relationships: { distributions: many('distributions', 'd') }
      }),
      [
        check('distributions/d/licence', 'DISTRIBUTION_LICENCE_REQUIRED'),
        check(
          'distributions/d/accessReference',
          'DISTRIBUTION_REFERENCE_INVALID'
        )
      ]
    )

    expect(statuses.distributions).toBe(inProgress)
  })

  test('Should hand back a check that names a member it does not know, for the page to log', () => {
    const unknown = check('aNewMember', 'A_NEW_CHECK')

    const result = workOutTaskStatuses(dataAsset(), [unknown, check('creator')])

    expect(result.unrecognised).toEqual([unknown])
    expect(result.statuses.get('access-and-provenance')).toBe(notStarted)
    expect(result.statuses.get('about')).toBe(completed)
  })

  test('Should read a data asset with no relationships at all', () => {
    expect(() =>
      workOutTaskStatuses({ id: 'DA11111', attributes: {} }, [])
    ).not.toThrow()
  })
})
