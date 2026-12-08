import { errorTable } from '#/server/common/helpers/catalogue-api/errors.js'
import { openApi } from '#/test-helpers/openapi.js'
import { managePages } from '../manage-pages.js'
import { kindOf } from '../questions/fields/field-kinds.js'
import {
  assignmentsPath,
  custodiansPath
} from '#/test-helpers/responsibility.js'
import { responsibilityQuestions } from './responsibility-questions.js'
import {
  assignmentsFull,
  custodiansFull,
  maxAssignments,
  maxCustodians
} from './responsibility-words.js'

/**
 * The definitions of the pages about who is responsible (UI-PAGES.md section
 * 5.6) agree with the registry of manage pages and the pinned contract, so a
 * page can't ask for a member the API doesn't have, send the wrong type, give
 * words to a code the operation can't answer, or be left unlinked.
 */

const mediaType = 'application/vnd.api+json'
const dataAssets = '/v1/data-assets/{dataAssetIdentifier}'
const sectionPath = (path) => `${dataAssets}/${path}`

function resolveRef(node) {
  if (!node?.$ref) {
    return node
  }
  const target = node.$ref
    .slice('#/'.length)
    .split('/')
    .reduce((parent, key) => parent?.[key], openApi)
  return resolveRef(target)
}

/** The request body's `data` schema of an operation */
function requestOf(path, method) {
  const operation = openApi.paths[path][method]
  const schema = resolveRef(operation.requestBody.content[mediaType].schema)
  return resolveRef(schema.properties.data)
}

/** The codes an operation's error responses name, and its descriptions */
function codesOf(path, method) {
  const { responses } = openApi.paths[path][method]
  return Object.values(responses).flatMap((response) => {
    const resolved = resolveRef(response)
    return resolved['x-error-codes'] ?? []
  })
}

function descriptionsOf(path, method) {
  const { responses } = openApi.paths[path][method]
  return Object.values(responses)
    .map((response) => resolveRef(response).description ?? '')
    .join('\n')
}

/**
 * Where each definition saves, in the contract: its path and method, the type
 * of its document, and the schema that says what it may send.
 */
const operations = new Map([
  [
    'responsibility/data-owner/add',
    [sectionPath('governance-assignments'), 'post']
  ],
  [
    'responsibility/data-steward/add',
    [sectionPath('governance-assignments'), 'post']
  ],
  ['responsibility/data-custodian/add', [sectionPath('custodians'), 'post']],
  [
    'responsibility/change-data-owner',
    [sectionPath('data-owner-changes'), 'post']
  ],
  [
    'responsibility/assignments/{assignmentId}/end',
    [sectionPath('governance-assignments/{assignmentId}'), 'patch']
  ],
  [
    'responsibility/assignments/{assignmentId}/withdraw',
    [sectionPath('governance-assignments/{assignmentId}'), 'patch']
  ],
  [
    'responsibility/custodians/{custodianId}/end',
    [sectionPath('custodians/{custodianId}'), 'patch']
  ],
  [
    'responsibility/custodians/{custodianId}/withdraw',
    [sectionPath('custodians/{custodianId}'), 'patch']
  ],
  ['responsibility/delivery-group', [dataAssets, 'patch']]
])

describe('The definitions of the pages about who is responsible', () => {
  const fields = responsibilityQuestions.flatMap((question) =>
    question.fields.map((field) => ({ question, field }))
  )

  test('Should be registered as the pages of U16, and every page of U16 that is built should be defined', () => {
    const registered = managePages
      .filter(({ pullRequest }) => pullRequest === 'U16')
      .map(({ path }) => path)
    const built = managePages
      .filter(({ pullRequest, isBuilt }) => pullRequest === 'U16' && isBuilt)
      .map(({ path }) => path)

    for (const { path } of responsibilityQuestions) {
      expect(registered, path).toContain(path)
    }
    expect(responsibilityQuestions.map(({ path }) => path).sort()).toEqual(
      built.sort()
    )
  })

  test('Should have a unique address under responsibility, and return to its summary', () => {
    const paths = responsibilityQuestions.map(({ path }) => path)

    expect(new Set(paths).size).toBe(paths.length)
    for (const { path, section } of responsibilityQuestions) {
      expect(section).toBe('responsibility')
      expect(path.startsWith('responsibility/'), path).toBe(true)
    }
  })

  test('Should keep who may use each page: only a catalogue administrator for each but the delivery group, which every manager may', () => {
    for (const { path, isAdministratorOnly } of responsibilityQuestions) {
      expect(Boolean(isAdministratorOnly), path).toBe(
        path !== 'responsibility/delivery-group'
      )
    }
  })

  test('Should name what is logged when a catalogue administrator saves, on every page for administrators and none other', () => {
    const actions = responsibilityQuestions
      .filter(({ isAdministratorOnly }) => isAdministratorOnly)
      .map(({ savedAction }) => savedAction)

    expect(actions.sort()).toEqual([
      'assignment-ended',
      'assignment-withdrawn',
      'custodian-ended',
      'custodian-withdrawn',
      'data-custodian-added',
      'data-owner-added',
      'data-owner-changed',
      'data-steward-added'
    ])
    expect(
      responsibilityQuestions.find(
        ({ path }) => path === 'responsibility/delivery-group'
      )
    ).not.toHaveProperty('savedAction')
  })

  test('Should keep every page that adds or changes something inside the data asset free of a saved answer, and say what it changes in each field, so the words of a published data asset are right', () => {
    for (const {
      path,
      hasSavedAnswers,
      fields: asked
    } of responsibilityQuestions) {
      if (path === 'responsibility/delivery-group') {
        continue
      }
      expect(hasSavedAnswers, path).toBe(false)
      for (const field of asked) {
        expect(['governanceAssignments', 'custodians'], path).toContain(
          field.changes
        )
      }
    }
  })

  test('Should ask only for members that the operation it saves to accepts, of the type it sends', () => {
    for (const question of responsibilityQuestions) {
      const [path, method] = operations.get(question.path)
      const request = requestOf(path, method)
      const attributes = Object.keys(
        resolveRef(request.properties.attributes).properties
      )
      const relationships = Object.keys(
        resolveRef(request.properties.relationships ?? {}).properties ?? {}
      )

      for (const field of question.fields) {
        const pointer = kindOf(field).pointers(field)[0].split('/')[2]
        const accepted =
          pointer === 'relationships' ? relationships : attributes
        expect(accepted, `${question.path} ${field.member}`).toContain(
          field.member
        )
      }
      if (question.save) {
        const target = question.save('DA11111')
        expect(request.properties.type.const, question.path).toBe(target.type)
        expect(target.method, question.path).toBe(method)
        expect(
          target.path
            .replace(/\/[0-9a-f-]{36}$/, '')
            .startsWith('/v1/data-assets/DA11111/'),
          question.path
        ).toBe(true)
      }
    }
  })

  test('Should send the governance role the contract has, for an assignment', () => {
    const roles = openApi.components.schemas.DataAssetGovernanceRoleLinkage
    const owner = responsibilityQuestions.find(
      ({ path }) => path === 'responsibility/data-owner/add'
    )

    expect(roles.properties.type.const).toBe('dataAssetGovernanceRoles')
    expect(owner.save('DA11111').relationships.governanceRole.data.type).toBe(
      'dataAssetGovernanceRoles'
    )
  })

  test('Should give words only to codes the operation can answer, and, for the codes the API gives with no member, only words that are the contract’s', () => {
    for (const question of responsibilityQuestions) {
      const [path, method] = operations.get(question.path)
      const codes = codesOf(path, method)

      for (const code of Object.keys(question.pageMessages ?? {})) {
        expect(codes, `${question.path} ${code}`).toContain(code)
        expect(Object.hasOwn(errorTable, code), code).toBe(true)
      }
      for (const field of question.fields) {
        for (const code of Object.keys(field.messages ?? {})) {
          if (/^[A-Z_]+$/.test(code) && !['REQUIRED'].includes(code)) {
            expect(
              Object.hasOwn(errorTable, code),
              `${question.path} ${code}`
            ).toBe(true)
          }
        }
      }
    }
  })

  test('Should use the limits the contract gives for a full list, in the words it gives', () => {
    expect(
      descriptionsOf(sectionPath('governance-assignments'), 'post')
    ).toContain(assignmentsFull)
    expect(descriptionsOf(sectionPath('custodians'), 'post')).toContain(
      custodiansFull
    )
    expect(maxAssignments).toBe(200)
    expect(maxCustodians).toBe(50)
  })

  test('Should give each field the words its kind needs, in plain sentences with no full stop', () => {
    for (const { question, field } of fields) {
      const label = `${question.path} ${field.id}`

      expect(question.heading, label).toBeTruthy()
      expect(field.question ?? field.label, label).toBeTruthy()
      for (const message of Object.values(field.messages ?? {})) {
        expect(message, label).toMatch(/^[A-Z“]/)
        expect(message.endsWith('.'), label).toBe(false)
      }
      if (field.hint) {
        expect(field.hint.endsWith('.'), label).toBe(false)
      }
    }
  })

  test('Should name the action on the button of every page that adds, changes, ends or withdraws, as the designer’s review asks', () => {
    for (const { path, submitText } of responsibilityQuestions) {
      if (path === 'responsibility/delivery-group') {
        expect(submitText).toBeUndefined()
      } else {
        expect(submitText, path).toBeTruthy()
        expect(submitText, path).not.toBe('Continue')
        expect(submitText, path).not.toBe('Save and continue')
      }
    }
  })

  test('Should reach the API at paths the code builds, for the contract’s operations', () => {
    expect(assignmentsPath).toBe(
      '/v1/data-assets/DA11115/governance-assignments'
    )
    expect(custodiansPath).toBe('/v1/data-assets/DA11115/custodians')
    for (const [path, method] of operations.values()) {
      expect(openApi.paths[path][method], `${method} ${path}`).toBeDefined()
    }
  })
})
