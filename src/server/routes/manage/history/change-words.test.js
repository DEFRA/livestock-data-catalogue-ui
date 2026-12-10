import {
  attributeLine,
  changeLines,
  formatChangeValue,
  itemLines,
  madeBy,
  maxValueLength,
  memberLabel
} from './change-words.js'

/**
 * The words of an entry of the change history (UI-PAGES.md section 5.17,
 * journeys 2 and 3 criterion 23). How the page shows them is tested through the
 * page (change-history.test.js).
 */

describe('#memberLabel', () => {
  test.each([
    ['updateFrequency', 'Update frequency'],
    ['lastReviewedDate', 'Last reviewed date'],
    ['deletionDate', 'Deletion date'],
    ['titleName', 'Title'],
    ['accessRightsDescription', 'Access rights'],
    ['reviewFrequencyMonthQuantity', 'Review frequency'],
    ['dataAssetType', 'Type'],
    ['organisation', 'Owning organisation'],
    ['domain', 'Domain']
  ])('Should call %s "%s"', (member, label) => {
    expect(memberLabel(member)).toBe(label)
  })
})

describe('#formatChangeValue', () => {
  test.each([
    ['Weekly', 'Weekly'],
    ['2027-03-31', '31 March 2027'],
    ['2027-13-45', '2027-13-45'],
    [12, '12'],
    [12_345, '12,345'],
    [true, 'yes'],
    [false, 'no'],
    [['Cattle', 'Sheep'], 'Cattle, Sheep'],
    [[], 'none'],
    ['', '']
  ])('Should show %j as "%s"', (value, text) => {
    expect(formatChangeValue(value)).toBe(text)
  })

  test.each([null, undefined])('Should give nothing for %s', (value) => {
    expect(formatChangeValue(value)).toBeNull()
  })

  test('Should cut a value to 100 characters with an ellipsis, at a word, and leave one of 100 as it is', () => {
    const words = 'word '.repeat(30)
    const exactly = 'x'.repeat(maxValueLength)

    const cut = formatChangeValue(words)

    expect(cut.endsWith('…')).toBe(true)
    expect(Array.from(cut).length).toBeLessThanOrEqual(maxValueLength + 1)
    expect(formatChangeValue(exactly)).toBe(exactly)
  })

  test('Should cut a list as well as text', () => {
    const cut = formatChangeValue(Array.from({ length: 40 }, () => 'Keyword'))

    expect(cut.endsWith('…')).toBe(true)
  })

  test('Should show nothing for a value of a kind the API does not send, which the response check refuses first', () => {
    expect(formatChangeValue({})).toBe('')
  })
})

describe('#attributeLine', () => {
  test.each([
    [
      { previousValue: 'Weekly', newValue: 'Daily' },
      'Update frequency changed from Weekly to Daily'
    ],
    [
      { previousValue: null, newValue: '2027-03-31' },
      'Update frequency set to 31 March 2027'
    ],
    [
      { previousValue: 'Weekly', newValue: null },
      'Update frequency removed (it was Weekly)'
    ],
    [{ previousValue: null, newValue: null }, 'Update frequency changed'],
    [
      { previousValue: ['A', 'B'], newValue: ['A'] },
      'Update frequency changed from A, B to A'
    ]
  ])('Should say %j as "%s"', (values, line) => {
    expect(attributeLine({ attributeName: 'updateFrequency', ...values })).toBe(
      line
    )
  })
})

describe('#itemLines', () => {
  const item = (extra) => ({
    memberName: 'distributions',
    changeKindCode: 'REMOVED',
    itemName: 'Movements API',
    ...extra
  })

  test.each([
    ['ADDED', 'Distribution Movements API added'],
    ['REMOVED', 'Distribution Movements API removed'],
    ['WITHDRAWN', 'Distribution Movements API withdrawn'],
    ['CHANGED', 'Distribution Movements API changed']
  ])('Should say %s as "%s"', (changeKindCode, line) => {
    expect(itemLines(item({ changeKindCode }))).toEqual([line])
  })

  test.each([
    ['categories', 'Category'],
    ['keywords', 'Keyword'],
    ['jurisdictions', 'Jurisdiction'],
    ['governanceAssignments', 'Assignment'],
    ['custodians', 'Data custodian'],
    ['dataAssetRelationships', 'Related resource'],
    ['somethingNew', 'Something new']
  ])('Should call an item of %s "%s"', (memberName, noun) => {
    expect(itemLines(item({ memberName }))[0]).toBe(
      `${noun} Movements API removed`
    )
  })

  test('Should have a line for each changed member of a changed item, with its name', () => {
    expect(
      itemLines(
        item({
          changeKindCode: 'CHANGED',
          attributeChanges: [
            {
              attributeName: 'name',
              previousValue: 'Movements',
              newValue: 'Movements API'
            },
            { attributeName: 'format', previousValue: 'CSV', newValue: 'JSON' }
          ]
        })
      )
    ).toEqual([
      'Distribution Movements API: Name changed from Movements to Movements API',
      'Distribution Movements API: Format changed from CSV to JSON'
    ])
  })

  test('Should cut a long name', () => {
    const [line] = itemLines(item({ itemName: 'word '.repeat(40) }))

    expect(line).toContain('…')
    expect(line.endsWith(' removed')).toBe(true)
  })
})

describe('#changeLines', () => {
  const entry = (extra) => ({
    changeTypeCode: 'CHANGED',
    attributeChanges: [],
    itemChanges: [],
    ...extra
  })
  const frequency = {
    attributeName: 'updateFrequency',
    previousValue: 'Weekly',
    newValue: 'Daily'
  }
  const state = {
    attributeName: 'publicationState',
    previousValue: 'Draft',
    newValue: 'Published'
  }

  test('Should say only what changed for a change', () => {
    expect(
      changeLines(
        entry({
          attributeChanges: [frequency],
          itemChanges: [
            {
              memberName: 'keywords',
              changeKindCode: 'ADDED',
              itemName: 'Cattle'
            }
          ]
        })
      )
    ).toEqual([
      'Update frequency changed from Weekly to Daily',
      'Keyword Cattle added'
    ])
  })

  test('Should say a change of the publication state as a change', () => {
    expect(changeLines(entry({ attributeChanges: [state] }))).toEqual([
      'Publication state changed from Draft to Published'
    ])
  })

  test('Should say "Changed" for a change with nothing listed', () => {
    expect(changeLines(entry())).toEqual(['Changed'])
  })

  test.each([
    ['PUBLISHED', 'Published'],
    ['DEPRECATED', 'Deprecated'],
    ['RETIRED', 'Retired'],
    ['CREATED', 'Created'],
    ['RETURNED_TO_DRAFT', 'Returned to draft'],
    ['SOMETHING_NEW', 'Something new']
  ])(
    'Should say %s first, as "%s", and no line for the publication state',
    (code, name) => {
      expect(
        changeLines(
          entry({
            changeTypeCode: code,
            attributeChanges: [
              state,
              {
                ...frequency,
                attributeName: 'deletionDate',
                previousValue: null,
                newValue: '2027-03-31'
              }
            ]
          })
        )
      ).toEqual([name, 'Deletion date set to 31 March 2027'])
    }
  )

  test('Should say only the name for an action with nothing else to say', () => {
    expect(changeLines(entry({ changeTypeCode: 'PUBLISHED' }))).toEqual([
      'Published'
    ])
  })
})

describe('#madeBy', () => {
  const found = { madeByDirectoryStatus: 'found' }

  test.each([
    ['DATA_STEWARD', 'Example Steward, data steward'],
    ['CATALOGUE_ADMINISTRATOR', 'Example Steward, catalogue administrator'],
    ['SOMETHING_NEW', 'Example Steward, something new']
  ])('Should give the name and the role: %s', (role, text) => {
    expect(
      madeBy({ madeByName: 'Example Steward', madeByRoleCode: role }, found)
    ).toBe(text)
  })

  test.each([
    ['unavailable', 'Name not available, data steward'],
    ['notFound', 'No longer in Microsoft Entra ID, data steward'],
    ['found', 'Name not available, data steward']
  ])(
    'Should say why there is no name when the directory said %s, and still give the role',
    (madeByDirectoryStatus, text) => {
      expect(
        madeBy(
          { madeByName: null, madeByRoleCode: 'DATA_STEWARD' },
          { madeByDirectoryStatus }
        )
      ).toBe(text)
    }
  )

  test.each([
    [null, 'no name'],
    ['', 'an empty name']
  ])(
    'Should say the service made a change it made itself when the role is SYSTEM and there is %s, with no person and no "Name not available"',
    (madeByName) => {
      expect(
        madeBy(
          { madeByName, madeByRoleCode: 'SYSTEM' },
          { madeByDirectoryStatus: 'notApplicable' }
        )
      ).toBe('Livestock Data Catalogue (automatic change)')
    }
  )

  test('Should still say who it was when a SYSTEM entry comes with a name, so a mislabelled change cannot hide the person, with the role in words', () => {
    const words = madeBy(
      { madeByName: 'Example Steward', madeByRoleCode: 'SYSTEM' },
      { madeByDirectoryStatus: 'notApplicable' }
    )

    expect(words).toBe('Example Steward, system')
    expect(words).not.toContain('Livestock Data Catalogue')
  })

  test('Should not give the service wording to a role that is not SYSTEM, even with the status notApplicable', () => {
    expect(
      madeBy(
        { madeByName: null, madeByRoleCode: 'DATA_STEWARD' },
        { madeByDirectoryStatus: 'notApplicable' }
      )
    ).toBe('Name not available, data steward')
  })

  test('Should treat an empty name as no name', () => {
    expect(
      madeBy(
        { madeByName: '', madeByRoleCode: 'DATA_STEWARD' },
        { madeByDirectoryStatus: 'unavailable' }
      )
    ).toBe('Name not available, data steward')
  })
})
