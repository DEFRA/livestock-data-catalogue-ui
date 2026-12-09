import { CatalogueApiError } from '#/server/common/helpers/catalogue-api/errors.js'
import {
  addingYes,
  backTo,
  flowOf,
  leadsTo,
  nextTo,
  withFlow
} from './question-address.js'
import {
  answerSourceOf,
  formRulesOf,
  saveDocument,
  savedValuesOf
} from './question-answers.js'
import { refusalPageFor } from './question-failures.js'

/**
 * The parts that let a question page be one of several steps, be about a record
 * inside the data asset, create a record, and explain a refusal as a page
 * (UI-PAGES.md section 5.7). How the pages behave is tested through the
 * distribution pages.
 */

const identifier = 'DA11111'
const distributionId = '00000000-0000-4000-8000-000000000601'
const newId = '00000000-0000-4000-8000-000000000602'
const base = `/manage/data-assets/${identifier}`

const built = new Set([
  'distributions/{distributionId}/type',
  'distributions/{distributionId}/format',
  'publish'
])
const links = (path, params) => {
  if (!built.has(path)) {
    return null
  }
  return `${base}/${path.replace('{distributionId}', params?.distributionId)}`
}

const steps = {
  previous: ({ isAdding, params }) =>
    isAdding
      ? { path: 'distributions/{distributionId}/type', params }
      : { path: 'distributions/{distributionId}/not-built', params },
  next: ({ saved, params }) => ({
    path: 'distributions/{distributionId}/format',
    params: { distributionId: saved?.data?.id ?? params.distributionId },
    isAdding: saved ? true : undefined
  })
}
const question = {
  path: 'distributions/{distributionId}/access-method',
  section: 'distributions',
  steps,
  fields: []
}
const plainQuestion = { path: 'about/title', section: 'about', fields: [] }
const params = { identifier, distributionId }

describe('#flowOf', () => {
  test('Should say the user is adding only for a page with steps and the one value it accepts', () => {
    expect(flowOf({ adding: addingYes }, question)).toEqual({
      returnTo: undefined,
      isAdding: true
    })
    expect(flowOf({ adding: 'no' }, question).isAdding).toBe(false)
    expect(flowOf({}, question).isAdding).toBe(false)
    expect(flowOf({ adding: addingYes }, plainQuestion).isAdding).toBe(false)
  })

  test('Should keep where the user came from', () => {
    expect(flowOf({ return: 'publish' }, plainQuestion).returnTo).toBe(
      'publish'
    )
  })
})

describe('#backTo', () => {
  const back = (flow, onQuestion = question) =>
    backTo({ identifier, question: onQuestion, flow, params, links })

  test('Should go to the step before while adding, still adding', () => {
    expect(back({ isAdding: true })).toBe(
      `${base}/distributions/${distributionId}/type?adding=yes`
    )
  })

  test('Should keep where the user came from through the steps', () => {
    expect(back({ isAdding: true, returnTo: 'publish' })).toBe(
      `${base}/distributions/${distributionId}/type?adding=yes&return=publish`
    )
  })

  test('Should go where a save leads when the step before is not a page that is built, or the page has no steps', () => {
    expect(back({ isAdding: false })).toBe(`${base}/distributions`)
    expect(back({ isAdding: false, returnTo: 'publish' })).toBe(
      `${base}/publish`
    )
    expect(back({ isAdding: true }, plainQuestion)).toBe(`${base}/about`)
  })
})

describe('#nextTo', () => {
  const next = (flow, extra = {}, onQuestion = question) =>
    nextTo({
      identifier,
      question: onQuestion,
      flow,
      params,
      answers: {},
      links,
      ...extra
    })

  test('Should start the steps of adding from the page that adds, with the ID of what it added', () => {
    expect(
      next(
        { isAdding: false },
        { saved: { data: { id: newId } }, params: { identifier } }
      )
    ).toBe(`${base}/distributions/${newId}/format?adding=yes`)
  })

  test('Should go on to the next step while adding, and leave the steps otherwise', () => {
    expect(next({ isAdding: false })).toBe(
      `${base}/distributions/${distributionId}/format`
    )
    expect(next({ isAdding: false }, {}, plainQuestion)).toBe(`${base}/about`)
    expect(
      next({ isAdding: false, returnTo: 'publish' }, {}, plainQuestion)
    ).toBe(`${base}/publish`)
  })

  test('Should lead to the section summary when there is no step after, and when the page of the step is not built', () => {
    const last = { ...question, steps: { next: () => null } }
    const unbuilt = {
      ...question,
      steps: {
        next: () => ({ path: 'distributions/{distributionId}/gone', params })
      }
    }

    expect(next({ isAdding: true }, {}, last)).toBe(`${base}/distributions`)
    expect(next({ isAdding: true }, {}, unbuilt)).toBe(`${base}/distributions`)
  })

  test('Should give the steps what the user answered', () => {
    const answers = { dataService: 'new' }
    const spy = vi.fn(() => null)

    next({ isAdding: true }, { answers }, { ...question, steps: { next: spy } })

    expect(spy).toHaveBeenCalledWith({
      isAdding: true,
      params,
      answers,
      saved: undefined
    })
  })
})

describe('#leadsTo', () => {
  test('Should lead to the section, or to "Check before you publish" for the one value it accepts', () => {
    expect(
      leadsTo({
        identifier,
        question: plainQuestion,
        returnTo: 'publish',
        links
      })
    ).toBe(`${base}/publish`)
    expect(
      leadsTo({
        identifier,
        question: plainQuestion,
        returnTo: 'elsewhere',
        links
      })
    ).toBe(`${base}/about`)
  })

  test('Should lead to the overview for a page that is not about a section, such as deprecating', () => {
    expect(
      leadsTo({
        identifier,
        question: { path: 'deprecate', fields: [] },
        returnTo: undefined,
        links
      })
    ).toBe(base)
  })
})

describe('A page with its own address to go to', () => {
  const goesTo = vi.fn(({ answers }) =>
    answers.confirm === 'yes' ? '/manage/data-assets/deleted' : null
  )
  const deleteQuestion = { path: 'delete', fields: [], goesTo }

  test('Should go to its address first, and to the overview when it has none', () => {
    const next = (answers) =>
      nextTo({
        identifier,
        question: deleteQuestion,
        flow: { isAdding: false },
        params,
        answers,
        links
      })

    expect(next({ confirm: 'yes' })).toBe('/manage/data-assets/deleted')
    expect(next({ confirm: 'no' })).toBe(base)
    expect(goesTo).toHaveBeenCalledWith({
      identifier,
      answers: { confirm: 'no' },
      links
    })
  })
})

describe('#formRulesOf', () => {
  test('Should accept the adding field only for a page with steps, and only the one value', () => {
    const withSteps = formRulesOf(question)
    const without = formRulesOf(plainQuestion)

    expect(Object.keys(withSteps).sort()).toEqual([
      'adding',
      'return',
      'revision'
    ])
    expect(Object.keys(without).sort()).toEqual(['return', 'revision'])
    expect(withSteps.adding.validate('yes').error).toBeUndefined()
    expect(withSteps.adding.validate('no').error).toBeDefined()
  })
})

describe('#answerSourceOf and #savedValuesOf', () => {
  const distribution = {
    type: 'distributions',
    id: distributionId,
    attributes: { name: 'Example Movements API' }
  }
  const context = {
    data: { attributes: { titleName: 'Example Animal Movements' } },
    included: new Map()
  }
  const field = {
    type: 'text',
    id: 'name',
    member: 'name',
    isRequired: true,
    maxLength: 200,
    messages: {}
  }
  const titleField = { ...field, id: 'titleName', member: 'titleName' }

  test('Should read the answers from the record the page is about, or from the data asset', () => {
    expect(answerSourceOf({ record: distribution }, context).data).toBe(
      distribution
    )
    expect(answerSourceOf({}, context).data).toBe(context.data)
    expect(
      savedValuesOf({ record: distribution, fields: [field] }, context)
    ).toEqual({ name: 'Example Movements API' })
    expect(savedValuesOf({ fields: [titleField] }, context)).toEqual({
      titleName: 'Example Animal Movements'
    })
  })
})

describe('#saveDocument for a record that is created', () => {
  const field = (member, value) => ({
    type: 'text',
    id: member,
    member,
    value
  })
  const fields = [field('name'), field('description')]
  const answers = { name: 'Example', description: null }
  const document = (target) =>
    saveDocument({ fields }, { type: 'distributions', ...target }, answers)

  test('Should leave out an optional answer left blank, because there is no old answer to remove', () => {
    expect(document({ leavesOutBlanks: true }).data.attributes).toEqual({
      name: 'Example'
    })
  })

  test('Should send null to remove the old answer when it is a change', () => {
    expect(document({}).data.attributes).toEqual({
      name: 'Example',
      description: null
    })
  })
})

describe('#withFlow', () => {
  test('Should add that the user is adding, and where they came from, and nothing when neither', () => {
    expect(withFlow('/x', { isAdding: false, returnTo: undefined })).toBe('/x')
    expect(withFlow('/x', { isAdding: true, returnTo: undefined })).toBe(
      '/x?adding=yes'
    )
    expect(withFlow('/x', { isAdding: false, returnTo: 'publish' })).toBe(
      '/x?return=publish'
    )
    expect(withFlow('/x', { isAdding: true, returnTo: 'publish' })).toBe(
      '/x?adding=yes&return=publish'
    )
  })
})

describe('#refusalPageFor', () => {
  const h = {
    view: vi.fn(() => ({ code: vi.fn((status) => ({ status })) }))
  }
  const error = (code) =>
    new CatalogueApiError({
      kind: 'refusal',
      code,
      status: 409,
      errors: [{ code, status: '409' }]
    })
  const refusals = {
    DEPRECATED_MUST_STAY_COMPLETE: ({ title }) => ({
      heading: `You cannot remove ${title}`,
      paragraphs: ['A made-up reason'],
      links: []
    })
  }

  test('Should give the page for a code the page has, with the data asset it is for', async () => {
    const response = await refusalPageFor(
      h,
      error('DEPRECATED_MUST_STAY_COMPLETE'),
      { refusals },
      { title: 'Example' }
    )

    expect(response).toEqual({ status: 409 })
    expect(h.view).toHaveBeenCalledWith(
      'manage/refusal',
      expect.objectContaining({
        heading: 'You cannot remove Example',
        list: [],
        closing: []
      })
    )
  })

  test('Should give the refusal the error, how the user came to the page and the client, for words and links that depend on them', async () => {
    const spy = vi.fn(() => ({ heading: 'x', paragraphs: [], links: [] }))
    const failure = error('DEPRECATED_MUST_STAY_COMPLETE')
    const flow = { isAdding: true, returnTo: 'publish' }
    const client = { get: vi.fn() }

    await refusalPageFor(
      h,
      failure,
      { refusals: { DEPRECATED_MUST_STAY_COMPLETE: spy } },
      { title: 'Example' },
      flow,
      client
    )

    expect(spy).toHaveBeenCalledWith(
      { title: 'Example' },
      { error: failure, flow, client }
    )
  })

  test('Should wait for a refusal that reads something to say what it says, and show its list', async () => {
    const asyncRefusals = {
      DRAFT_IS_LINKED: async () => ({
        heading: 'You cannot delete Example',
        paragraphs: ['Other data assets link to it:'],
        list: ['Example One'],
        closing: ['You can retire it instead.'],
        links: []
      })
    }

    await refusalPageFor(
      h,
      error('DRAFT_IS_LINKED'),
      { refusals: asyncRefusals },
      {}
    )

    expect(h.view).toHaveBeenLastCalledWith(
      'manage/refusal',
      expect.objectContaining({
        list: ['Example One'],
        closing: ['You can retire it instead.']
      })
    )
  })

  test('Should give nothing for a code the page has no refusal for, or a page with none', async () => {
    expect(await refusalPageFor(h, error('OTHER'), { refusals }, {})).toBeNull()
    expect(await refusalPageFor(h, error('OTHER'), {}, {})).toBeNull()
  })
})
