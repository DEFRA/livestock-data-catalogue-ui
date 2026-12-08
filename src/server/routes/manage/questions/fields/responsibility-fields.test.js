import { clearRecordNamesCache } from '#/server/common/helpers/catalogue-api/record-names.js'
import { checkForm } from '#/server/common/helpers/forms/form-checks.js'
import {
  choiceField,
  deliveryGroupsList,
  noneValue,
  organisationsList
} from './choice-field.js'
import { loadChoicesFor } from './field-kinds.js'
import { no, yes, yesNoField } from './yes-no-field.js'

/**
 * The kinds of question that the responsibility pages added (UI-PAGES.md
 * section 5.6): choosing from every organisation or delivery group, the choice
 * of "None", and confirming with "Yes" or "No".
 */

const agencyId = '00000000-0000-4000-8000-000000000001'
const departmentId = '00000000-0000-4000-8000-000000000002'
const groupId = '00000000-0000-4000-8000-000000000101'
const otherGroupId = '00000000-0000-4000-8000-000000000102'

/** A client that answers each path with the list it is given, one page */
function clientFor(lists) {
  return {
    get: vi.fn(async (path) => ({
      body: { data: lists[path], links: { next: null } }
    }))
  }
}

const organisation = (id, name) => ({
  type: 'organisations',
  id,
  attributes: { name }
})
const deliveryGroup = (id, name, organisationId) => ({
  type: 'deliveryGroups',
  id,
  attributes: { name },
  relationships: {
    organisation: { data: { type: 'organisations', id: organisationId } }
  }
})

const radios = {
  id: 'deliveryGroup',
  member: 'deliveryGroup',
  type: 'radios',
  list: deliveryGroupsList,
  question: 'Which delivery group supports this data asset?',
  noneText: 'None',
  isRequired: true,
  messages: { REQUIRED: 'Select a delivery group, or select None' }
}

function check(kind, field, payload, choices) {
  return checkForm(
    { [field.id]: kind.rule(field, choices) },
    { [field.id]: kind.read(field, payload) },
    [field.id]
  )
}

describe('Choosing from every organisation or delivery group (UD24)', () => {
  beforeEach(() => {
    clearRecordNamesCache()
  })

  test('Should offer every organisation by name, A to Z', async () => {
    const client = clientFor({
      '/v1/organisations': [
        organisation(departmentId, 'Example Department'),
        organisation(agencyId, 'Example Agency'),
        { type: 'organisations', id: 'x', attributes: {} }
      ]
    })

    const { organisation: choices } = await loadChoicesFor(client, [
      { id: 'organisation', type: 'radios', list: organisationsList }
    ])

    expect(choices).toEqual([
      { value: agencyId, text: 'Example Agency' },
      { value: departmentId, text: 'Example Department' }
    ])
  })

  test('Should offer every delivery group, A to Z, with its organisation as the hint', async () => {
    const client = clientFor({
      '/v1/delivery-groups': [
        deliveryGroup(otherGroupId, 'Zeta Group', departmentId),
        deliveryGroup(groupId, 'Alpha Group', agencyId),
        { type: 'deliveryGroups', id: 'no-name', attributes: {} }
      ],
      '/v1/organisations': [
        organisation(agencyId, 'Example Agency'),
        organisation(departmentId, 'Example Department')
      ]
    })

    const { deliveryGroup: choices } = await loadChoicesFor(client, [radios])

    expect(choices).toEqual([
      { value: groupId, text: 'Alpha Group', hint: 'Example Agency' },
      { value: otherGroupId, text: 'Zeta Group', hint: 'Example Department' }
    ])
  })

  test('Should offer a delivery group whose organisation has no name with no hint', async () => {
    const client = clientFor({
      '/v1/delivery-groups': [deliveryGroup(groupId, 'Alpha Group', agencyId)],
      '/v1/organisations': []
    })

    const { deliveryGroup: choices } = await loadChoicesFor(client, [radios])

    expect(choices).toEqual([{ value: groupId, text: 'Alpha Group', hint: '' }])
  })
})

describe('The choice kind with "None" (UI-PAGES.md section 5.6)', () => {
  const choices = [
    { value: groupId, text: 'Alpha Group', hint: 'Example Agency' }
  ]

  test('Should list the choices, then an "or" divider and "None"', () => {
    const { macro, params } = choiceField.view(radios, {
      values: { deliveryGroup: '' },
      fieldErrors: {},
      isPageHeading: true,
      choices
    })

    expect(macro).toBe('radios')
    expect(params.items).toEqual([
      {
        value: groupId,
        text: 'Alpha Group',
        label: { classes: 'govuk-!-text-break-word' },
        hint: { text: 'Example Agency', classes: 'app-break-anywhere' },
        checked: false
      },
      { divider: 'or' },
      { value: noneValue, text: 'None', checked: false }
    ])
  })

  test('Should check the choice that was answered, "None" included', () => {
    const view = (answer) =>
      choiceField.view(radios, {
        values: { deliveryGroup: answer },
        fieldErrors: {},
        isPageHeading: true,
        choices
      }).params.items

    expect(view(groupId)[0].checked).toBe(true)
    expect(view(noneValue)[2].checked).toBe(true)
    expect(view(noneValue)[0].checked).toBe(false)
  })

  test('Should add nothing for a question that has no "None"', () => {
    const { params } = choiceField.view(
      { ...radios, noneText: undefined },
      {
        values: {},
        fieldErrors: {},
        isPageHeading: true,
        choices
      }
    )

    expect(params.items).toHaveLength(1)
  })

  test('Should accept a choice that was offered or "None", and nothing else', () => {
    expect(
      check(choiceField, radios, { deliveryGroup: groupId }, choices)
    ).toMatchObject({ formErrors: null })
    expect(
      check(choiceField, radios, { deliveryGroup: noneValue }, choices)
        .formErrors
    ).toBeNull()
    for (const answer of ['', 'someone-else', 'NONE']) {
      expect(
        check(choiceField, radios, { deliveryGroup: answer }, choices)
          .formErrors.fieldErrors.deliveryGroup.text,
        answer
      ).toBe('Select a delivery group, or select None')
    }
  })

  test('Should refuse "None" on a question that does not offer it', () => {
    const withoutNone = { ...radios, noneText: undefined }

    expect(
      check(choiceField, withoutNone, { deliveryGroup: noneValue }, choices)
        .formErrors
    ).not.toBeNull()
  })

  test('Should send a choice as a link, and "None" as no link, which removes the delivery group', () => {
    expect(choiceField.document(radios, groupId)).toEqual({
      relationships: {
        deliveryGroup: { data: { type: 'deliveryGroups', id: groupId } }
      }
    })
    expect(choiceField.document(radios, noneValue)).toEqual({
      relationships: { deliveryGroup: { data: null } }
    })
  })

  test('Should compare "None" with no saved answer as the same, for a change someone else made first', () => {
    expect(choiceField.canonical(radios, { deliveryGroup: noneValue })).toBe(
      choiceField.canonical(radios, { deliveryGroup: '' })
    )
    expect(choiceField.canonical(radios, { deliveryGroup: groupId })).toBe(
      groupId
    )
  })
})

describe('The yes or no kind (UI-PAGES.md section 5.6)', () => {
  const field = {
    id: 'withdrawnFlag',
    member: 'withdrawnFlag',
    type: 'yesNo',
    question: 'Are you sure you want to withdraw this person?',
    hint: 'Only withdraw one added by mistake',
    isRequired: true,
    messages: { REQUIRED: 'Select yes if you want to withdraw this person' }
  }

  test('Should be inline radios of "Yes" and "No", with nothing chosen at first', () => {
    const { macro, params } = yesNoField.view(field, {
      values: yesNoField.values(field),
      fieldErrors: {},
      isPageHeading: true
    })

    expect(macro).toBe('radios')
    expect(params.classes).toBe('govuk-radios--inline')
    expect(params.items).toEqual([
      { value: yes, text: 'Yes', checked: false },
      { value: no, text: 'No', checked: false }
    ])
    expect(params.hint).toEqual({ text: field.hint })
    expect(params.fieldset.legend.isPageHeading).toBe(true)
  })

  test('Should keep the answer given', () => {
    const items = (answer) =>
      yesNoField
        .view(field, {
          values: { withdrawnFlag: answer },
          fieldErrors: {},
          isPageHeading: true
        })
        .params.items.map(({ checked }) => checked)

    expect(items(yes)).toEqual([true, false])
    expect(items(no)).toEqual([false, true])
  })

  test('Should accept "yes" and "no", and give the same message for anything else, or no answer', () => {
    expect(
      check(yesNoField, field, { withdrawnFlag: yes }).formErrors
    ).toBeNull()
    expect(
      check(yesNoField, field, { withdrawnFlag: no }).formErrors
    ).toBeNull()
    for (const payload of [
      {},
      { withdrawnFlag: '' },
      { withdrawnFlag: 'maybe' }
    ]) {
      expect(
        check(yesNoField, field, payload).formErrors.fieldErrors.withdrawnFlag
          .text
      ).toBe('Select yes if you want to withdraw this person')
    }
  })

  test('Should send the flag only for "yes"', () => {
    expect(yesNoField.document(field, yes)).toEqual({
      attributes: { withdrawnFlag: true }
    })
    expect(yesNoField.document(field, no)).toEqual({ attributes: {} })
  })

  test('Should know its form field, answer, comparison and API member', () => {
    expect(Object.keys(yesNoField.formRule(field))).toEqual(['withdrawnFlag'])
    expect(yesNoField.canonical(field, { withdrawnFlag: yes })).toBe(yes)
    expect(yesNoField.canonical(field, {})).toBe('')
    expect(yesNoField.describe()).toEqual({})
    expect(yesNoField.pointers(field)).toEqual([
      '/data/attributes/withdrawnFlag'
    ])
  })
})
