import Joi from 'joi'

import {
  savingSeenAtOnce,
  savingTakesItOut
} from '#/server/common/content/material-members.js'
import { CatalogueApiError } from '#/server/common/helpers/catalogue-api/errors.js'
import {
  changeDocument,
  saveDocument,
  saveTargetOf,
  savedValuesOf
} from './question-answers.js'
import { assertCanUse, resolveQuestion } from './question-context.js'
import { conflictErrorsOf, pageErrorsOf } from './question-failures.js'
import { noticeFor } from './question-notice.js'
import { buildQuestionView } from './question-view.js'

/**
 * What a question page does when it saves something inside the data asset
 * instead of changing the data asset (UI-PAGES.md section 5.6): where it saves,
 * the words of an error that names no member, the words that depend on the
 * data asset, and who may use it.
 */

const identifier = 'DA11111'
const personId = '00000000-0000-4000-8000-000000000301'
const assignmentId = '00000000-0000-4000-8000-000000000701'

const addOwner = {
  path: 'responsibility/data-owner/add',
  section: 'responsibility',
  heading: 'Add a data owner',
  hasSavedAnswers: false,
  submitText: 'Add data owner',
  beforeFields: {
    paragraphs: ['If the person is not listed, add them first.'],
    hasRegisterPersonLink: true
  },
  fields: [
    {
      id: 'person',
      member: 'person',
      changes: 'governanceAssignments',
      type: 'radios',
      list: 'people',
      label: 'Who is the data owner?',
      messages: { REQUIRED: 'Select the data owner' }
    },
    {
      id: 'effectiveFromDate',
      member: 'effectiveFromDate',
      changes: 'governanceAssignments',
      type: 'date',
      label: 'When did they become the data owner?',
      dateName: 'the date they became the data owner',
      messages: { REQUIRED: 'Enter the date they became the data owner' }
    }
  ],
  save: (dataAssetIdentifier) => ({
    method: 'post',
    path: `/v1/data-assets/${dataAssetIdentifier}/governance-assignments`,
    type: 'dataAssetGovernanceAssignments',
    relationships: {
      governanceRole: {
        data: { type: 'dataAssetGovernanceRoles', id: 'DATA_OWNER' }
      }
    },
    schema: Joi.any()
  })
}

describe('Where a question page saves', () => {
  const titleQuestion = {
    fields: [
      {
        id: 'titleName',
        member: 'titleName',
        type: 'text',
        control: 'text',
        maxLength: 200,
        isRequired: true,
        messages: {}
      }
    ]
  }

  test('Should change the data asset unless the page says otherwise', () => {
    const target = saveTargetOf(titleQuestion, identifier)

    expect(target).toMatchObject({
      method: 'patch',
      path: `/v1/data-assets/${identifier}`,
      type: 'dataAssets',
      id: identifier
    })
    expect(
      changeDocument(titleQuestion, identifier, { titleName: 'A' })
    ).toEqual({
      data: {
        type: 'dataAssets',
        id: identifier,
        attributes: { titleName: 'A' }
      }
    })
  })

  test('Should add a record inside the data asset, with the members the page always sends', () => {
    const target = saveTargetOf(addOwner, identifier)

    expect(target.method).toBe('post')
    expect(target.path).toBe(
      `/v1/data-assets/${identifier}/governance-assignments`
    )
    expect(
      saveDocument(addOwner, target, {
        person: personId,
        effectiveFromDate: '2026-12-01'
      })
    ).toEqual({
      data: {
        type: 'dataAssetGovernanceAssignments',
        attributes: { effectiveFromDate: '2026-12-01' },
        relationships: {
          person: { data: { type: 'people', id: personId } },
          governanceRole: {
            data: { type: 'dataAssetGovernanceRoles', id: 'DATA_OWNER' }
          }
        }
      }
    })
  })

  test('Should change a record inside the data asset by its ID, sending only an attribute', () => {
    const question = {
      fields: [
        {
          id: 'effectiveToDate',
          member: 'effectiveToDate',
          type: 'date',
          dateName: 'the end date',
          isRequired: true,
          messages: {}
        }
      ]
    }
    const target = {
      method: 'patch',
      type: 'dataAssetGovernanceAssignments',
      id: assignmentId
    }

    expect(
      saveDocument(question, target, { effectiveToDate: '2027-03-31' })
    ).toEqual({
      data: {
        type: 'dataAssetGovernanceAssignments',
        id: assignmentId,
        attributes: { effectiveToDate: '2027-03-31' }
      }
    })
  })

  test('Should have no saved answer for a page that adds something, whatever the data asset has under the same name', () => {
    const context = {
      data: {
        attributes: {},
        relationships: {
          person: { data: { type: 'people', id: personId } }
        }
      },
      included: new Map()
    }

    expect(savedValuesOf(addOwner, context)).toEqual({})
  })
})

describe('The words of an error that names no member', () => {
  const question = {
    fields: [{ id: 'person' }, { id: 'effectiveFromDate' }],
    pageMessages: {
      LIST_FULL: { text: 'A data asset can have up to 200 assignments' },
      ASSIGNMENT_OVERLAP: {
        text: ({ answers, choices }) =>
          `${choices.person.find(({ value }) => value === answers.person).text} is already a data owner`,
        field: 'effectiveFromDate'
      }
    }
  }
  const errorWith = (...codes) =>
    new CatalogueApiError({
      kind: 'field',
      code: codes[0],
      errors: codes.map((code) => ({ code, status: '409' }))
    })
  const details = {
    answers: { person: personId },
    choices: { person: [{ value: personId, text: 'Example Person' }] }
  }

  test('Should show the words on the first field, and link the summary to it', () => {
    expect(pageErrorsOf(errorWith('LIST_FULL'), question, details)).toEqual({
      errorSummary: [
        { text: 'A data asset can have up to 200 assignments', href: '#person' }
      ],
      fieldErrors: {
        person: { text: 'A data asset can have up to 200 assignments' }
      }
    })
  })

  test('Should show the words on the field the page names, with words that name who was chosen', () => {
    expect(
      pageErrorsOf(errorWith('ASSIGNMENT_OVERLAP'), question, details)
    ).toEqual({
      errorSummary: [
        {
          text: 'Example Person is already a data owner',
          href: '#effectiveFromDate'
        }
      ],
      fieldErrors: {
        effectiveFromDate: { text: 'Example Person is already a data owner' }
      }
    })
  })

  test('Should say nothing for a code the page has no words for, or a page with none', () => {
    expect(
      pageErrorsOf(errorWith('NO_SUCH_CODE'), question, details)
    ).toBeNull()
    expect(
      pageErrorsOf(errorWith('LIST_FULL'), { fields: [{ id: 'a' }] }, details)
    ).toBeNull()
  })
})

describe('A change someone else made first, on a page that adds something', () => {
  test('Should only say the data asset changed, because there is no saved answer to name', () => {
    const errors = conflictErrorsOf({
      question: addOwner,
      posted: {
        person: personId,
        'effectiveFromDate-day': '1',
        'effectiveFromDate-month': '12',
        'effectiveFromDate-year': '2026'
      },
      fresh: { data: { attributes: {} }, included: new Map(), choices: {} }
    })

    expect(errors.summaryTitle).toBe(
      'Someone else changed this data asset after you opened this page'
    )
    expect(errors.errorSummary).toEqual([
      { text: 'Check your answer, then save it again', href: '#person' }
    ])
    expect(errors.fieldErrors).toEqual({})
  })
})

describe('What saving says on a page that changes something inside the data asset', () => {
  test('Should warn on a published data asset that every answer changes the assignments, which is material', () => {
    expect(noticeFor('PUBLISHED', addOwner.fields)).toEqual({
      warning: savingTakesItOut,
      inset: null
    })
    expect(noticeFor('DEPRECATED', addOwner.fields).inset).toBe(
      savingSeenAtOnce
    )
  })

  test('Should name the answer that is material when only some are', () => {
    const fields = [
      { ...addOwner.fields[0], changes: undefined, member: 'versionNumber' },
      addOwner.fields[1]
    ]

    expect(noticeFor('PUBLISHED', fields).warning).toBe(
      'Changing your answer to “When did they become the data owner?” will take this data asset out of the catalogue until you publish it again.'
    )
  })
})

describe('A page that is made for the data asset it is about', () => {
  const definition = {
    path: 'responsibility/assignments/{assignmentId}/end',
    section: 'responsibility',
    heading: 'When does someone stop being a data steward?',
    fields: [
      {
        member: 'effectiveToDate',
        type: 'date',
        dateName: 'the end date',
        messages: { REQUIRED: 'Enter the end date' }
      }
    ],
    resolve: ({ params }) => ({
      heading: `Heading for ${params.assignmentId}`
    })
  }

  test('Should have the words that the data asset gives, with its fields completed', () => {
    const question = resolveQuestion(definition, {
      data: {},
      included: new Map(),
      params: { assignmentId }
    })

    expect(question.heading).toBe(`Heading for ${assignmentId}`)
    expect(question.path).toBe(definition.path)
    expect(question.fields[0]).toMatchObject({
      id: 'effectiveToDate',
      isRequired: true
    })
  })

  test('Should be the definition itself when it has no words that depend on the data asset', () => {
    const plain = { path: 'x', fields: [] }

    expect(resolveQuestion(plain, {})).toBe(plain)
  })
})

describe('A page of a question view that has its own words', () => {
  const context = {
    identifier,
    title: 'Example Animal Movements',
    state: 'DRAFT',
    choices: {
      person: [{ value: personId, text: 'Example Person', hint: 'Agency' }]
    }
  }
  const build = (isAdministrator) =>
    buildQuestionView({
      question: addOwner,
      context,
      values: {},
      formErrors: null,
      flow: { returnTo: undefined, isAdding: false },
      params: {},
      revision: 3,
      isAdministrator,
      links: () => null
    })

  test('Should put its words before the questions, and name the action on its button', () => {
    const view = build(false)

    expect(view.beforeFields).toEqual({
      paragraphs: ['If the person is not listed, add them first.'],
      link: null
    })
    expect(view.submitText).toBe('Add data owner')
    expect(view.heading).toBe('Add a data owner')
    expect(view.formAction).toBe(
      '/manage/data-assets/DA11111/responsibility/data-owner/add'
    )
  })

  test('Should offer an administrator a link to register a person who is not listed', () => {
    expect(build(true).beforeFields.link).toEqual({
      text: 'Register a person',
      href: '/admin/people/find'
    })
  })
})

describe('#assertCanUse: who may use a page for a data asset', () => {
  const request = () => ({ logger: { warn: vi.fn() } })
  const documentOf = (state, permissions) => ({
    data: {
      relationships: {
        publicationState: { data: { type: 'publicationStates', id: state } }
      },
      meta: { permissions }
    }
  })
  const manager = { canManage: true, canAssignRoles: false }
  const administrator = { canManage: true, canAssignRoles: true }

  test('Should let a manager use any page that is not for administrators only, in any state', () => {
    for (const state of ['DRAFT', 'PUBLISHED', 'DEPRECATED', 'RETIRED']) {
      expect(() =>
        assertCanUse(request(), {}, documentOf(state, manager))
      ).not.toThrow()
    }
  })

  test('Should refuse someone who does not manage the data asset, whatever the page', () => {
    const permissions = { canManage: false, canAssignRoles: true }

    for (const definition of [{}, { isAdministratorOnly: true }]) {
      expect(() =>
        assertCanUse(request(), definition, documentOf('DRAFT', permissions))
      ).toThrow()
    }
  })

  test('Should let only someone the API says can assign roles use a page for administrators only', () => {
    const definition = { isAdministratorOnly: true }

    expect(() =>
      assertCanUse(request(), definition, documentOf('DRAFT', administrator))
    ).not.toThrow()
    expect(() =>
      assertCanUse(request(), definition, documentOf('DRAFT', manager))
    ).toThrow()
  })

  test('Should leave a retired data asset to its own page, so it is not asked about roles', () => {
    expect(() =>
      assertCanUse(
        request(),
        { isAdministratorOnly: true },
        documentOf('RETIRED', manager)
      )
    ).not.toThrow()
  })
})
