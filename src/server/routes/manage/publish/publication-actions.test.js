import { actionsForChecks } from './publication-actions.js'

const distributionId = '00000000-0000-4000-8000-000000000601'
const base = '/manage/data-assets/DA11115'

/** A stand-in for `linksFor`: every page is built */
function links(path, params) {
  return `${base}/${path.replace('{distributionId}', params?.distributionId ?? '')}`
}

function actionsFor(
  checks,
  {
    isFirstPublication = true,
    canAssignRoles = true,
    linkTo = links,
    names = new Map([[distributionId, 'Example API']])
  } = {}
) {
  return actionsForChecks({
    checks: checks.map(([code, member]) => ({
      code,
      member,
      detail: `Detail for ${member}`
    })),
    links: linkTo,
    distributionNames: names,
    isFirstPublication,
    canAssignRoles
  })
}

describe('Publication checks as actions (UI-PAGES.md section 3.3)', () => {
  test.each([
    [
      'ATTRIBUTE_OUTSTANDING',
      'dataAssetType',
      'say what type of data it is',
      'about/type'
    ],
    [
      'ATTRIBUTE_OUTSTANDING',
      'domain',
      'choose its livestock domain',
      'about/domain'
    ],
    [
      'ATTRIBUTE_OUTSTANDING',
      'metadataDate',
      'save the title again to date this entry',
      'about/title'
    ],
    [
      'CATEGORY_REQUIRED',
      'categories',
      'add at least one category',
      'classification/categories'
    ],
    [
      'KEYWORD_REQUIRED',
      'keywords',
      'add at least one keyword',
      'classification/keywords'
    ],
    [
      'JURISDICTION_REQUIRED',
      'jurisdictions',
      'say where the data asset applies',
      'classification/jurisdictions'
    ],
    [
      'ATTRIBUTE_OUTSTANDING',
      'lifecycleState',
      'say what stage the data asset is at',
      'status/lifecycle'
    ],
    [
      'ATTRIBUTE_OUTSTANDING',
      'updateFrequency',
      'say how often the data is updated',
      'status/update-frequency'
    ],
    [
      'ATTRIBUTE_OUTSTANDING',
      'accessRightsDescription',
      'say who can access and use the data',
      'access-and-provenance/access-rights'
    ],
    [
      'ATTRIBUTE_OUTSTANDING',
      'provenanceDescription',
      'say where the data comes from',
      'access-and-provenance/provenance'
    ],
    [
      'ATTRIBUTE_OUTSTANDING',
      'creator',
      'say who created the data',
      'access-and-provenance/creator'
    ],
    [
      'ATTRIBUTE_OUTSTANDING',
      'creationDate',
      'give the date the data asset was created',
      'dates/created'
    ],
    [
      'ATTRIBUTE_OUTSTANDING',
      'modificationDate',
      'give the date the data was last changed',
      'dates/last-changed'
    ],
    [
      'ATTRIBUTE_OUTSTANDING',
      'validFromDate',
      'give the date the data asset is valid from',
      'dates/valid'
    ],
    [
      'DATES_CONFLICT',
      'modificationDate',
      'correct the date the data was last changed, which is before the date it was created',
      'dates/last-changed'
    ],
    [
      'DATES_CONFLICT',
      'validToDate',
      'correct the date the data asset is valid to, which is before the date it is valid from',
      'dates/valid'
    ],
    [
      'DATES_CONFLICT',
      'coverageEndDate',
      'correct the period the data covers, which ends before it starts',
      'dates/coverage'
    ],
    [
      'DATES_CONFLICT',
      'nextReviewDate',
      'correct the next review date, which is before the last review',
      'review/record'
    ],
    [
      'DATA_OWNER_REQUIRED',
      'governanceAssignments',
      'add a data owner',
      'responsibility/data-owner/add'
    ],
    [
      'DATA_STEWARD_REQUIRED',
      'governanceAssignments',
      'add a data steward',
      'responsibility/data-steward/add'
    ],
    [
      'DISTRIBUTION_REQUIRED',
      'distributions',
      'add at least one distribution',
      'distributions/add'
    ],
    [
      'INFORMATION_ASSET_REQUIRED',
      'informationAsset',
      'choose the information asset that governs this data asset',
      'information-asset/choose'
    ]
  ])('Should turn %s on %s into "%s"', (code, member, text, path) => {
    const { actions, unrecognised } = actionsFor([[code, member]])

    expect(actions).toEqual([{ text, href: `${base}/${path}` }])
    expect(unrecognised).toEqual([])
  })

  describe.each([
    [
      'DISTRIBUTION_ATTRIBUTE_OUTSTANDING',
      'distributionType',
      'say what type of distribution Example API is',
      'type'
    ],
    [
      'DISTRIBUTION_ATTRIBUTE_OUTSTANDING',
      'accessMethod',
      'say how Example API is accessed',
      'access-method'
    ],
    [
      'DISTRIBUTION_ATTRIBUTE_OUTSTANDING',
      'authenticationMethod',
      'say what authentication Example API needs',
      'authentication'
    ],
    [
      'DISTRIBUTION_FORMAT_REQUIRED',
      'distributionFormat',
      'give the distribution Example API a format',
      'format'
    ],
    [
      'DISTRIBUTION_LICENCE_REQUIRED',
      'licence',
      'give the distribution Example API a licence',
      'licence'
    ],
    [
      'DISTRIBUTION_REFERENCE_INVALID',
      'accessReference',
      'correct the addresses of Example API',
      'addresses'
    ],
    [
      'DISTRIBUTION_REFERENCE_INVALID',
      'downloadReference',
      'correct the addresses of Example API',
      'addresses'
    ]
  ])('A distribution check, %s on %s', (code, member, text, slug) => {
    test('Should name the distribution and link to its own page', () => {
      const { actions } = actionsFor([
        [code, `distributions/${distributionId}/${member}`]
      ])

      expect(actions).toEqual([
        { text, href: `${base}/distributions/${distributionId}/${slug}` }
      ])
    })
  })

  describe('DATES_CONFLICT on the acceptance date', () => {
    const check = [['DATES_CONFLICT', 'acceptanceDate']]

    test('Should say the Creation Date is after today before the first publication', () => {
      expect(actionsFor(check, { isFirstPublication: true }).actions).toEqual([
        {
          text: 'correct the date the data asset was created, which is after today',
          href: `${base}/dates/created`
        }
      ])
    })

    test('Should say it is after the date it was accepted once it has been published', () => {
      expect(actionsFor(check, { isFirstPublication: false }).actions).toEqual([
        {
          text: 'correct the date the data asset was created, which is after the date it was accepted',
          href: `${base}/dates/created`
        }
      ])
    })
  })

  describe('Who adds the data owner and data steward', () => {
    test.each([
      [
        'DATA_OWNER_REQUIRED',
        'ask a catalogue administrator to add a data owner'
      ],
      [
        'DATA_STEWARD_REQUIRED',
        'ask a catalogue administrator to add a data steward'
      ]
    ])(
      'Should send a user who cannot assign roles to the summary for %s',
      (code, text) => {
        const { actions } = actionsFor([[code, 'governanceAssignments']], {
          canAssignRoles: false
        })

        expect(actions).toEqual([{ text, href: `${base}/responsibility` }])
      }
    )
  })

  describe('A page that is not built', () => {
    const unbuilt = (builtPaths) => (path, params) =>
      builtPaths.includes(path) ? links(path, params) : null

    test('Should show the action with no link when its page is not built, such as recording a review', () => {
      const { actions } = actionsFor([['DATES_CONFLICT', 'nextReviewDate']], {
        linkTo: unbuilt(['review'])
      })

      expect(actions).toEqual([
        {
          text: 'correct the next review date, which is before the last review',
          href: null
        }
      ])
    })

    test('Should show the action with no link when nothing can stand in for the page', () => {
      const { actions } = actionsFor([['CATEGORY_REQUIRED', 'categories']], {
        linkTo: unbuilt([])
      })

      expect(actions).toEqual([
        { text: 'add at least one category', href: null }
      ])
    })
  })

  describe('A check the UI does not know', () => {
    test.each([
      ['an unknown code', 'A_NEW_CHECK', 'somethingNew'],
      ['an unknown member of a known code', 'ATTRIBUTE_OUTSTANDING', 'colour'],
      [
        'a distribution check with no distribution',
        'DISTRIBUTION_LICENCE_REQUIRED',
        'licence'
      ],
      [
        'a distribution ID that is not a UUID',
        'DISTRIBUTION_LICENCE_REQUIRED',
        'distributions/../../licence'
      ],
      [
        'a distribution path with extra parts',
        'DISTRIBUTION_LICENCE_REQUIRED',
        `distributions/${distributionId}/licence/extra`
      ],
      [
        'a data asset member given a distribution',
        'ATTRIBUTE_OUTSTANDING',
        `distributions/${distributionId}/domain`
      ]
    ])(
      'Should show %s as its detail with no link, and report it',
      (_name, code, member) => {
        const { actions, unrecognised } = actionsFor([[code, member]])

        expect(actions).toEqual([{ text: `Detail for ${member}`, href: null }])
        expect(unrecognised).toEqual([{ code, member }])
      }
    )

    test('Should keep the other checks in their order around it', () => {
      const { actions } = actionsFor([
        ['CATEGORY_REQUIRED', 'categories'],
        ['A_NEW_CHECK', 'somethingNew'],
        ['KEYWORD_REQUIRED', 'keywords']
      ])

      expect(actions.map(({ text }) => text)).toEqual([
        'add at least one category',
        'Detail for somethingNew',
        'add at least one keyword'
      ])
    })
  })

  test('Should use a stand-in name for a distribution the data asset does not list', () => {
    const { actions } = actionsFor(
      [
        [
          'DISTRIBUTION_LICENCE_REQUIRED',
          `distributions/${distributionId}/licence`
        ]
      ],
      { names: new Map() }
    )

    expect(actions[0].text).toBe(
      'give the distribution this distribution a licence'
    )
  })
})
