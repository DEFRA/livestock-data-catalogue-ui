import {
  savingSeenAtOnce,
  savingTakesItOut
} from '#/server/common/content/material-members.js'
import { buildQuestionView } from './question-view.js'
import { leadsTo, questionAddress } from './question-address.js'
import {
  apiFieldsOf,
  changeDocument,
  checkAnswers,
  formRulesOf,
  savedValuesOf
} from './question-answers.js'
import {
  conflictErrorsOf,
  mustStayCompleteErrors
} from './question-failures.js'
import { noticeFor } from './question-notice.js'
import { questionRoutes } from './question-routes.js'

/**
 * The parts every question page is made of (UI-PAGES.md sections 1 and 5.5),
 * with questions written as the definitions write them.
 */

const text = (id, extra = {}) => ({
  type: 'text',
  control: 'text',
  id,
  member: id,
  maxLength: 20,
  isRequired: true,
  messages: { REQUIRED: `Enter ${id}`, TOO_LONG: `${id} is too long` },
  ...extra
})
const date = (id, label) => ({
  type: 'date',
  id,
  member: id,
  label,
  dateName: `the ${label}`,
  isRequired: false,
  messages: { NOT_A_DATE: 'Not a date' }
})

const titleQuestion = {
  path: 'about/title',
  section: 'about',
  heading: 'What is it called?',
  fields: [{ ...text('titleName'), question: 'What is it called?' }]
}
const validQuestion = {
  path: 'dates/valid',
  section: 'dates',
  heading: 'When is it valid?',
  fields: [
    {
      ...date('validFromDate', 'Valid from'),
      isRequired: true,
      messages: {}
    },
    {
      ...date('validToDate', 'Valid to (optional)'),
      dateOrderMessage: ({ attributes, answer }) =>
        `To ${answer} is before ${attributes.validFromDate}`,
      messages: { DATE_ORDER: 'Not used' }
    }
  ]
}

describe('#noticeFor (UD15, UI-PAGES.md section 1)', () => {
  const material = { member: 'titleName', question: 'Title' }
  const alsoMaterial = { member: 'description', question: 'Description' }
  const plain = { member: 'versionNumber', question: 'Version' }

  test.each(['DRAFT', 'RETIRED', null, 'SOMETHING_ELSE'])(
    'Should say nothing for %s',
    (state) => {
      expect(noticeFor(state, [material])).toEqual({
        warning: null,
        inset: null
      })
    }
  )

  test('Should warn on a published data asset when every answer on the page is material', () => {
    expect(noticeFor('PUBLISHED', [material])).toEqual({
      warning: savingTakesItOut,
      inset: null
    })
    expect(noticeFor('PUBLISHED', [material, alsoMaterial]).warning).toBe(
      savingTakesItOut
    )
  })

  test('Should name the material answers, joined with "or", when the page has both kinds', () => {
    expect(noticeFor('PUBLISHED', [material, plain]).warning).toBe(
      'Changing your answer to “Title” will take this data asset out of the catalogue until you publish it again.'
    )
    expect(
      noticeFor('PUBLISHED', [material, plain, alsoMaterial]).warning
    ).toBe(
      'Changing your answer to “Title” or “Description” will take this data asset out of the catalogue until you publish it again.'
    )
  })

  test('Should name an answer by its label when it has one', () => {
    expect(
      noticeFor('PUBLISHED', [
        { member: 'validFromDate', label: 'Valid from' },
        plain
      ]).warning
    ).toContain('“Valid from”')
  })

  test('Should say catalogue users will see the change at once when no answer is material, or the data asset is deprecated', () => {
    expect(noticeFor('PUBLISHED', [plain])).toEqual({
      warning: null,
      inset: savingSeenAtOnce
    })
    expect(noticeFor('DEPRECATED', [material])).toEqual({
      warning: null,
      inset: savingSeenAtOnce
    })
  })
})

describe('The answers of a page', () => {
  const choices = {}

  test('Should accept the form of the page and nothing else, with the revision and the one place it may return to', () => {
    const rules = formRulesOf(validQuestion)

    expect(Object.keys(rules).sort()).toEqual(
      [
        'return',
        'revision',
        'validFromDate-day',
        'validFromDate-month',
        'validFromDate-year',
        'validToDate-day',
        'validToDate-month',
        'validToDate-year'
      ].sort()
    )
    expect(rules.return.validate('publish').error).toBeUndefined()
    expect(rules.return.validate('elsewhere').error).toBeDefined()
    expect(rules.revision.validate('12').error).toBeUndefined()
    expect(rules.revision.validate('0').error).toBeDefined()
  })

  test('Should read the saved answers of every question, by the names of the form', () => {
    const data = {
      attributes: { validFromDate: '2026-01-02', validToDate: '2027-12-31' }
    }

    expect(savedValuesOf(validQuestion, { data })).toEqual({
      'validFromDate-day': '2',
      'validFromDate-month': '1',
      'validFromDate-year': '2026',
      'validToDate-day': '31',
      'validToDate-month': '12',
      'validToDate-year': '2027'
    })
  })

  test('Should check every question at once, and give the answers as the API wants them', () => {
    const { answers, formErrors } = checkAnswers(
      validQuestion,
      {
        'validFromDate-day': '2',
        'validFromDate-month': 'Jan',
        'validFromDate-year': '2026',
        'validToDate-day': '',
        'validToDate-month': '',
        'validToDate-year': ''
      },
      choices
    )

    expect(formErrors).toBeNull()
    expect(answers).toEqual({ validFromDate: '2026-01-02', validToDate: '' })
  })

  test('Should find every problem at once, in the order of the page', () => {
    const { formErrors } = checkAnswers(
      validQuestion,
      {
        'validToDate-day': '1',
        'validToDate-month': '',
        'validToDate-year': '2026'
      },
      choices
    )

    expect(formErrors.errorSummary).toEqual([
      { text: 'Enter the Valid from', href: '#validFromDate' },
      {
        text: 'The Valid to (optional) must include a month',
        href: '#validToDate'
      }
    ])
  })

  test('Should send only the members of the page, with a blank optional answer as null', () => {
    expect(
      changeDocument(validQuestion, 'DA11111', {
        validFromDate: '2026-01-02',
        validToDate: ''
      })
    ).toEqual({
      data: {
        type: 'dataAssets',
        id: 'DA11111',
        attributes: { validFromDate: '2026-01-02', validToDate: null }
      }
    })
  })

  test('Should send relationships and attributes together, and each only when there are some', () => {
    const question = {
      fields: [
        text('titleName'),
        {
          type: 'radios',
          id: 'domain',
          member: 'domain',
          list: 'domains'
        }
      ]
    }

    expect(
      changeDocument(question, 'DA11111', { titleName: 'A', domain: 'ANIMAL' })
        .data
    ).toEqual({
      type: 'dataAssets',
      id: 'DA11111',
      attributes: { titleName: 'A' },
      relationships: { domain: { data: { type: 'domains', id: 'ANIMAL' } } }
    })
  })

  test("Should say where the API's errors are shown, by the member it names, with a date out of order in words that name the other date", () => {
    const data = { attributes: { validFromDate: '2026-05-01' } }

    const fields = apiFieldsOf(validQuestion, data, {
      validFromDate: '2026-05-01',
      validToDate: '2026-04-01'
    })

    expect(Object.keys(fields)).toEqual([
      '/data/attributes/validFromDate',
      '/data/attributes/validToDate'
    ])
    expect(fields['/data/attributes/validToDate'].id).toBe('validToDate')
    expect(fields['/data/attributes/validToDate'].messages.DATE_ORDER).toBe(
      'To 2026-04-01 is before 2026-05-01'
    )
    expect(fields['/data/attributes/validFromDate'].messages).toEqual({})
  })
})

describe('#leadsTo and #questionAddress', () => {
  const links = (published) => (path) =>
    path === 'publish' && published
      ? '/manage/data-assets/DA11111/publish'
      : null

  test('Should give the address of the question', () => {
    expect(questionAddress('DA11111', titleQuestion)).toBe(
      '/manage/data-assets/DA11111/about/title'
    )
  })

  test('Should lead to the section summary', () => {
    expect(
      leadsTo({
        identifier: 'DA11111',
        question: titleQuestion,
        returnTo: undefined,
        links: links(true)
      })
    ).toBe('/manage/data-assets/DA11111/about')
  })

  test('Should lead to "Check before you publish" for the one value it accepts, when that page exists', () => {
    const lead = (returnTo, published) =>
      leadsTo({
        identifier: 'DA11111',
        question: titleQuestion,
        returnTo,
        links: links(published)
      })

    expect(lead('publish', true)).toBe('/manage/data-assets/DA11111/publish')
    expect(lead('publish', false)).toBe('/manage/data-assets/DA11111/about')
    expect(lead('https://example.com', true)).toBe(
      '/manage/data-assets/DA11111/about'
    )
  })
})

describe('What a page says when the API did not just save the answer', () => {
  test('Should put "it must keep everything" on the first question, linking to it', () => {
    const errors = mustStayCompleteErrors(validQuestion)

    expect(errors.errorSummary).toEqual([
      {
        text: 'Catalogue users can still see this data asset, so it must keep everything it needs to be published',
        href: '#validFromDate'
      }
    ])
    expect(Object.keys(errors.fieldErrors)).toEqual(['validFromDate'])
  })

  test('Should name what each question was changed to, for the questions whose answer differs, and keep the others out', () => {
    const fresh = {
      data: {
        attributes: { validFromDate: '2026-02-03', validToDate: '2027-01-01' }
      },
      included: new Map(),
      choices: {}
    }

    const errors = conflictErrorsOf({
      question: validQuestion,
      posted: {
        'validFromDate-day': '3',
        'validFromDate-month': '2',
        'validFromDate-year': '2026',
        'validToDate-day': '5',
        'validToDate-month': '6',
        'validToDate-year': '2027'
      },
      fresh
    })

    expect(errors.summaryTitle).toBe(
      'Someone else changed this data asset after you opened this page'
    )
    expect(errors.errorSummary).toEqual([
      {
        text: 'Someone else changed this to 1 January 2027. Check your answer, then save it again',
        href: '#validToDate'
      }
    ])
    expect(Object.keys(errors.fieldErrors)).toEqual(['validToDate'])
  })
})

describe('#buildQuestionView', () => {
  const context = {
    identifier: 'DA11111',
    title: 'Example Animal Movements',
    state: 'DRAFT',
    choices: {}
  }
  const build = (extra) =>
    buildQuestionView({
      question: validQuestion,
      context,
      values: {},
      formErrors: null,
      flow: { returnTo: undefined, isAdding: false },
      params: {},
      revision: 3,
      isAdministrator: false,
      links: () => null,
      ...extra
    })

  test('Should give a page that asks several questions its own heading, and one that asks one the question as its heading', () => {
    expect(build().heading).toBe('When is it valid?')
    expect(build().pageTitle).toBe('When is it valid?')
    expect(build({ question: titleQuestion }).heading).toBeUndefined()
  })

  test('Should link the error summary to the first box at fault', () => {
    const view = build({
      values: {
        'validFromDate-day': '1',
        'validFromDate-month': '',
        'validFromDate-year': '2026'
      },
      formErrors: {
        errorSummary: [{ text: 'x', href: '#validFromDate' }],
        fieldErrors: { validFromDate: { text: 'x' } }
      }
    })

    expect(view.errorSummary).toEqual([
      { text: 'x', href: '#validFromDate-month' }
    ])
    expect(view.hasErrors).toBe(true)
  })

  test('Should keep an error summary link it does not know, as it is', () => {
    const view = build({
      formErrors: {
        errorSummary: [{ text: 'x', href: '#other' }],
        fieldErrors: {}
      }
    })

    expect(view.errorSummary[0].href).toBe('#other')
  })

  test('Should add the register link after the people only for an administrator', () => {
    const question = {
      ...titleQuestion,
      afterFields: {
        paragraphs: ['If the person is not listed, add them first.'],
        hasRegisterPersonLink: true
      }
    }

    expect(build({ question, isAdministrator: false }).afterFields).toEqual({
      paragraphs: ['If the person is not listed, add them first.'],
      link: null
    })
    expect(build({ question, isAdministrator: true }).afterFields.link).toEqual(
      { text: 'Register a person', href: '/admin/people/find' }
    )
    expect(build().afterFields).toEqual({ paragraphs: [], link: null })
  })

  describe('A page for an action (deprecate, retire, delete)', () => {
    const action = {
      path: 'retire',
      heading: 'Retire Example',
      hasOwnHeading: true,
      hasNoSavingNotice: true,
      submitClasses: 'govuk-button--warning',
      intro: {
        warning: 'It cannot be undone.',
        paragraphs: ['A made-up paragraph'],
        link: { text: 'Change the state', path: 'status/lifecycle' }
      },
      fields: [{ ...text('answer'), question: 'Why?', label: 'Why?' }]
    }

    test('Should have its own heading even though it asks one question, and name the question as a label', () => {
      const view = build({ question: action })

      expect(view.heading).toBe('Retire Example')
      expect(view.pageTitle).toBe('Retire Example')
    })

    test('Should say nothing about what saving does to a published data asset, whatever the answers', () => {
      const view = build({
        question: {
          ...action,
          fields: [{ ...action.fields[0], member: 'titleName' }]
        },
        context: { ...context, state: 'PUBLISHED' }
      })

      expect(view.warning).toBeNull()
      expect(view.inset).toBeNull()
    })

    test('Should have the button the page says, and no section, so the back link goes to the overview', () => {
      const view = build({ question: action })

      expect(view.submitClasses).toBe('govuk-button--warning')
      expect(view.backHref).toBe('/manage/data-assets/DA11111')
    })

    test('Should say what it says first, with the link only when its page is built', () => {
      const built = build({
        question: action,
        links: (path) => `/manage/data-assets/DA11111/${path}`
      })

      expect(built.intro).toEqual({
        warning: 'It cannot be undone.',
        paragraphs: ['A made-up paragraph'],
        link: {
          text: 'Change the state',
          href: '/manage/data-assets/DA11111/status/lifecycle'
        }
      })
      expect(build({ question: action }).intro.link).toBeNull()
      expect(build().intro).toBeNull()
    })

    test('Should have no warning and no paragraphs when the page says none', () => {
      const view = build({
        question: { ...action, intro: { paragraphs: ['Only words'] } }
      })

      expect(view.intro).toEqual({
        warning: null,
        paragraphs: ['Only words'],
        link: null
      })
      expect(
        build({ question: { ...action, intro: { warning: 'Only a warning' } } })
          .intro
      ).toEqual({ warning: 'Only a warning', paragraphs: [], link: null })
    })

    test('Should offer the one answer it can still take only when the search has nothing to choose from', () => {
      const question = {
        ...action,
        searchAlternative: {
          fieldId: 'replacement',
          value: 'none',
          buttonText: 'Deprecate without a replacement'
        }
      }
      const searchOf = (hidesForm) => ({ view: { hidesForm } })

      expect(
        build({ question, context: { ...context, search: searchOf(true) } })
          .alternative
      ).toEqual({
        fieldId: 'replacement',
        value: 'none',
        buttonText: 'Deprecate without a replacement',
        action: '/manage/data-assets/DA11111/retire'
      })
      expect(
        build({ question, context: { ...context, search: searchOf(false) } })
          .alternative
      ).toBeNull()
      expect(build({ question }).alternative).toBeNull()
      expect(build().alternative).toBeNull()
    })
  })
})

describe('A save that fails in the UI itself, not in the API', () => {
  const dataAsset = {
    data: {
      type: 'dataAssets',
      id: 'DA11111',
      attributes: { titleName: 'Example Animal Movements' },
      relationships: {
        publicationState: { data: { type: 'publicationStates', id: 'DRAFT' } }
      },
      meta: { permissions: { canManage: true } }
    }
  }

  test("Should not hide a defect: an error that is not the API's is thrown, for the problem page and the log", async () => {
    const [, save] = questionRoutes(titleQuestion)
    const defect = new TypeError('a defect in the UI')
    const request = {
      params: { identifier: 'DA11111' },
      payload: { revision: '3', titleName: 'Another' },
      query: {},
      app: { userCapabilities: {} },
      catalogueApi: {
        get: async () => ({ body: dataAsset, revision: 3 }),
        patch: async () => {
          throw defect
        }
      }
    }

    await expect(save.handler(request, {})).rejects.toBe(defect)
  })
})
