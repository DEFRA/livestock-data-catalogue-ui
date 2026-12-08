import { buildSectionPage, warningFor } from './section-view.js'

const material = { members: ['titleName'], changeHref: '/x' }
const notMaterial = { members: ['versionNumber'], changeHref: '/x' }
const allWarning =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const someWarning =
  'Changing some of these answers will take this data asset out of the catalogue until you publish it again. Each question tells you if it will.'

describe('#warningFor (UI-PAGES.md section 5.4, UD15)', () => {
  test('Should say every change is material when every answer the user can change is', () => {
    expect(warningFor('PUBLISHED', [material, material])).toBe(allWarning)
  })

  test('Should say some are when only some are', () => {
    expect(warningFor('PUBLISHED', [material, notMaterial])).toBe(someWarning)
  })

  test('Should say nothing when none is', () => {
    expect(warningFor('PUBLISHED', [notMaterial])).toBeNull()
  })

  test('Should count a link to a missing answer as one the user can change', () => {
    const missing = {
      members: ['dataAssetType'],
      changeHref: undefined,
      isAction: true
    }

    expect(warningFor('PUBLISHED', [missing, material])).toBe(allWarning)
  })

  test('Should not count an answer the user cannot change, such as the identifier or one whose question is not built', () => {
    const shown = { members: [], changeHref: null }
    const notBuilt = { members: ['titleName'], changeHref: null }

    expect(warningFor('PUBLISHED', [material, shown, notBuilt])).toBe(
      allWarning
    )
    expect(warningFor('PUBLISHED', [shown, notBuilt])).toBeNull()
  })

  test.each(['DRAFT', 'DEPRECATED', 'RETIRED', null])(
    'Should say nothing for a %s data asset',
    (state) => {
      expect(warningFor(state, [material])).toBeNull()
    }
  )
})

describe('#buildSectionPage when the user cannot change the data asset', () => {
  const section = { title: 'Review', path: 'review' }
  const spec = {
    hasRecordReview: true,
    rows: ({ answerRow }) => [
      answerRow({
        key: 'Review frequency',
        value: 'Every 12 months',
        question: 'review/frequency',
        hiddenText: 'review frequency'
      })
    ]
  }

  function pageFor(permissions, state = 'PUBLISHED') {
    return buildSectionPage({
      section,
      spec,
      document: {
        data: {
          id: 'DA11111',
          attributes: { titleName: 'Example' },
          relationships: {
            publicationState: { data: { type: 'publicationStates', id: state } }
          },
          meta: { permissions }
        }
      },
      names: {},
      links: (path) => `/manage/data-assets/DA11111/${path}`,
      message: null
    })
  }

  test('Should have a Change link and the Record a review button when the API says the user manages it', () => {
    const page = pageFor({ canManage: true })

    expect(page.rows[0].changeHref).toBe(
      '/manage/data-assets/DA11111/review/frequency'
    )
    expect(page.recordReviewHref).toBe(
      '/manage/data-assets/DA11111/review/record'
    )
  })

  test.each([
    ['canManage is false', { canManage: false }],
    ['the API gives no permissions', undefined]
  ])(
    'Should have no Change link and no Record a review button when %s',
    (_why, permissions) => {
      const page = pageFor(permissions)

      expect(page.rows[0].changeHref).toBeNull()
      expect(page.recordReviewHref).toBeNull()
    }
  )

  test('Should have none for a retired data asset, even for its manager', () => {
    const page = pageFor({ canManage: true }, 'RETIRED')

    expect(page.rows[0].changeHref).toBeNull()
    expect(page.recordReviewHref).toBeNull()
  })
})
