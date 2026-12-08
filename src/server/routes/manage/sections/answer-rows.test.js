import {
  createRowBuilder,
  nameOfCode,
  notProvided,
  shownRow
} from './answer-rows.js'

const everything = () => '/to/the/question'
const nothing = () => null

function rowsFor({ canChange = true, linkTo = everything } = {}) {
  return createRowBuilder({ canChange, linkTo })
}

describe('#nameOfCode', () => {
  const names = new Map([['A', 'Name of A']])

  test('Should give the name of a code', () => {
    expect(nameOfCode(names, 'A')).toBe('Name of A')
  })

  test('Should say "Name not available" for a code the list has no name for, never the code', () => {
    expect(nameOfCode(names, 'B')).toBe('Name not available')
  })

  test.each([null, undefined])(
    'Should give nothing when there is no code (%s), so the answer counts as not given',
    (code) => {
      expect(nameOfCode(names, code)).toBeUndefined()
    }
  )
})

describe('#createRowBuilder', () => {
  test('Should give an answer a Change link, with hidden text that names it', () => {
    const answerRow = rowsFor()

    expect(
      answerRow({
        key: 'Data asset type',
        value: 'Master Data',
        question: 'about/type',
        hiddenText: 'data asset type',
        members: ['dataAssetType']
      })
    ).toEqual({
      key: 'Data asset type',
      hiddenText: 'data asset type',
      members: ['dataAssetType'],
      kind: 'text',
      text: 'Master Data',
      changeHref: '/to/the/question'
    })
  })

  test('Should use the hidden text it is given, never one made from the key', () => {
    const row = rowsFor()({
      key: 'Valid',
      value: 'x',
      question: 'q',
      hiddenText: 'dates it is valid'
    })

    expect(row.hiddenText).toBe('dates it is valid')
  })

  test('Should refuse a row with a question and no hidden text, so a Change link never names its answer by accident', () => {
    expect(() =>
      rowsFor()({ key: 'Created', value: 'x', question: 'dates/created' })
    ).toThrow('The row "Created" has a question but no hidden text')
    expect(() =>
      rowsFor()({ key: 'Created', value: 'x', question: 'q', hiddenText: '' })
    ).toThrow(TypeError)
  })

  test('Should need no hidden text for a row with no question', () => {
    expect(rowsFor()({ key: 'Title', value: 'x' }).changeHref).toBeNull()
  })

  test('Should show a list of answers as items, with the language of a keyword', () => {
    const row = rowsFor()({
      key: 'Keywords',
      value: [{ text: 'Cattle' }, { text: 'Gwartheg', lang: 'cy' }],
      question: 'classification/keywords',
      hiddenText: 'keywords'
    })

    expect(row.kind).toBe('items')
    expect(row.items).toEqual([
      { text: 'Cattle' },
      { text: 'Gwartheg', lang: 'cy' }
    ])
  })

  test('Should give no Change link when the user cannot change the data asset', () => {
    const row = rowsFor({ canChange: false })({
      key: 'Title',
      value: 'x',
      question: 'about/title',
      hiddenText: 'title'
    })

    expect(row.changeHref).toBeNull()
  })

  test('Should give no Change link for a question whose page is not built', () => {
    const row = rowsFor({ linkTo: nothing })({
      key: 'Title',
      value: 'x',
      question: 'about/title',
      hiddenText: 'title'
    })

    expect(row.changeHref).toBeNull()
  })

  test('Should give no Change link to a row with no question', () => {
    expect(rowsFor()({ key: 'Title', value: 'x' }).changeHref).toBeNull()
  })

  test('Should link a required answer that is not given to its question, with no Change link', () => {
    const row = rowsFor()({
      key: 'Created',
      question: 'dates/created',
      hiddenText: 'date created',
      members: ['creationDate'],
      isRequired: true,
      missingText: 'Enter the date the data asset was created'
    })

    expect(row).toMatchObject({
      kind: 'link',
      href: '/to/the/question',
      text: 'Enter the date the data asset was created',
      isAction: true
    })
    expect(row.changeHref).toBeUndefined()
  })

  test.each([
    ['text of only spaces', '   '],
    ['an empty list', []],
    ['nothing', undefined],
    ['null', null]
  ])('Should count %s as an answer that is not given', (_what, value) => {
    const row = rowsFor()({
      key: 'Created',
      value,
      question: 'dates/created',
      hiddenText: 'date created',
      isRequired: true,
      missingText: 'Enter it'
    })

    expect(row.kind).toBe('link')
  })

  test.each([
    ['the question is not built', { linkTo: nothing }],
    ['the user cannot change the data asset', { canChange: false }]
  ])(
    'Should say "Not provided" for a required answer that is not given when %s, with no link',
    (_why, options) => {
      const row = rowsFor(options)({
        key: 'Created',
        question: 'dates/created',
        hiddenText: 'date created',
        isRequired: true,
        missingText: 'Enter it'
      })

      expect(row).toMatchObject({
        kind: 'text',
        text: notProvided,
        changeHref: null
      })
    }
  )

  test('Should say "Not provided" for an optional answer left out, and keep its Change link', () => {
    const row = rowsFor()({
      key: 'Version',
      question: 'about/version',
      hiddenText: 'version'
    })

    expect(row).toMatchObject({
      kind: 'text',
      text: 'Not provided',
      changeHref: '/to/the/question'
    })
  })

  test('Should ask for the address of the question only for a user who can change the data asset', () => {
    const linkTo = vi.fn(() => '/x')

    rowsFor({ canChange: false, linkTo })({
      key: 'Title',
      value: 'x',
      question: 'about/title',
      hiddenText: 'title'
    })

    expect(linkTo).not.toHaveBeenCalled()
  })
})

describe('#shownRow', () => {
  test('Should show a value that cannot be changed', () => {
    expect(shownRow('Identifier', 'DA11111')).toEqual({
      key: 'Identifier',
      members: [],
      changeHref: null,
      kind: 'text',
      text: 'DA11111'
    })
  })

  test.each([undefined, '', '  '])(
    'Should say "Not provided" when there is no value (%j)',
    (value) => {
      expect(shownRow('Approved by', value).text).toBe('Not provided')
    }
  )
})
