import {
  isMaterialMember,
  materialMembers
} from '#/server/common/content/material-members.js'
import { errorTable } from '#/server/common/helpers/catalogue-api/errors.js'
import { referenceLists } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { openApi } from '#/test-helpers/openapi.js'
import { managePages } from '../manage-pages.js'
import { sections } from '../manage-sections.js'
import {
  dataServicesList,
  peopleList
} from '../questions/fields/choice-field.js'
import { kindOf } from '../questions/fields/field-kinds.js'
import { distributionQuestions } from './distribution-questions.js'
import { addSteps, questionOrder, stepsFor } from './distribution-steps.js'
import {
  distributionsFull,
  distributionsInclude,
  maxDistributions,
  summaryInclude
} from './distribution-words.js'

/**
 * The definitions of the distribution pages (UI-PAGES.md section 5.7) agree
 * with the registry of manage pages, the table of sections and the pinned
 * contract, so a page can't ask for a member the API doesn't have, none is left
 * unlinked, and the steps lead to pages that exist.
 */

const schemas = openApi.components.schemas
const distributionAttributes = schemas.DistributionAttributes.properties
const distributionRelationships = schemas.DistributionRelationships.properties
const dataServiceAttributes =
  schemas.DataService.properties.attributes.properties
const wordsOfAMessage = /^[A-Z“]/
const id = '00000000-0000-4000-8000-000000000601'

const fields = distributionQuestions.flatMap((question) =>
  question.fields.map((field) => ({ question, field }))
)

describe('The distribution question definitions', () => {
  test('Should be registered as the pages of U17, built, and every page of U17 should be defined', () => {
    const registered = managePages.filter(
      ({ pullRequest }) => pullRequest === 'U17'
    )

    expect(registered.every(({ isBuilt }) => isBuilt)).toBe(true)
    expect(distributionQuestions.map(({ path }) => path).sort()).toEqual(
      registered.map(({ path }) => path).sort()
    )
  })

  test('Should have a unique address under the distributions, which return to a section that is built', () => {
    const paths = distributionQuestions.map(({ path }) => path)

    expect(new Set(paths).size).toBe(paths.length)
    for (const { path, section } of distributionQuestions) {
      expect(path.startsWith(`${section}/`), path).toBe(true)
      expect(
        sections.find((entry) => entry.path === section)?.isBuilt,
        path
      ).toBe(true)
    }
  })

  test('Should save only members of a distribution that the API accepts, and of a data service for the page that adds one', () => {
    for (const { question, field } of fields) {
      const label = `${question.path} ${field.member}`
      const isDataService = question.path.endsWith('add-data-service')
      const attributes = isDataService
        ? dataServiceAttributes
        : distributionAttributes
      const members = kindOf(field)
        .pointers(field)[0]
        .includes('/relationships/')
        ? distributionRelationships
        : attributes

      if (field.member !== 'confirm') {
        expect(Object.keys(members), label).toContain(field.member)
      }
    }
  })

  test('Should say that every field changes the distributions, which the contract marks material (UD15)', () => {
    for (const { question, field } of fields) {
      expect(field.changes, `${question.path} ${field.id}`).toBe(
        'distributions'
      )
    }
    expect(isMaterialMember('distributions')).toBe(true)
    expect(materialMembers.has('distributions')).toBe(true)
    for (const [member, schema] of Object.entries({
      ...distributionAttributes,
      ...distributionRelationships
    })) {
      expect(schema['x-material'], member).toBe(true)
    }
  })

  test('Should give each field the words its kind needs, in plain sentences with no full stop', () => {
    for (const { question, field } of fields) {
      const label = `${question.path} ${field.id}`

      expect(question.heading, label).toBeTruthy()
      expect(field.question ?? field.label, label).toBeTruthy()
      for (const message of Object.values(field.messages ?? {})) {
        expect(message, label).toMatch(wordsOfAMessage)
        expect(message.endsWith('.'), label).toBe(false)
      }
      if (field.hint) {
        expect(field.hint.endsWith('.'), label).toBe(false)
      }
    }
  })

  test('Should end the label of an optional answer with "(optional)", and never a required one', () => {
    for (const { question, field } of fields) {
      if (['text', 'address', 'bytes'].includes(field.type)) {
        const isMarked = [question.heading, field.label]
          .filter(Boolean)
          .some((name) => name.endsWith('(optional)'))

        expect(isMarked, `${question.path} ${field.id}`).toBe(!field.isRequired)
      }
    }
  })

  test('Should be required exactly where it has a REQUIRED message, for the name and the title, and not the endpoint address, which is optional', () => {
    const required = fields
      .filter(({ field }) => field.isRequired)
      .map(({ question, field }) => `${question.path}:${field.member}`)

    expect(required).toEqual(
      expect.arrayContaining([
        'distributions/add:name',
        'distributions/{distributionId}/name:name',
        'distributions/{distributionId}/add-data-service:titleName',
        'distributions/{distributionId}/type:distributionType',
        'distributions/{distributionId}/licence:licence'
      ])
    )
    expect(required).not.toContain(
      'distributions/{distributionId}/add-data-service:endpointReference'
    )
    for (const { field } of fields) {
      expect(field.isRequired).toBe(
        Object.hasOwn(field.messages ?? {}, 'REQUIRED')
      )
    }
  })

  test('Should warn against keys, tokens and passwords on every address a user types', () => {
    const addresses = fields.filter(({ field }) => field.type === 'address')

    expect(addresses.length).toBeGreaterThanOrEqual(4)
    for (const { question, field } of addresses) {
      expect(field.hint, `${question.path} ${field.id}`).toBe(
        'Do not include keys, tokens or passwords in the address'
      )
    }
  })

  test('Should offer choices from a list the UI knows, and a list of data services', () => {
    for (const { field } of fields.filter(
      ({ field }) => field.type === 'radios'
    )) {
      expect(
        field.list === dataServicesList ||
          (field.list !== peopleList &&
            Object.hasOwn(referenceLists, field.list)),
        field.id
      ).toBe(true)
      // A choice is made through a relationship named as the API names it
      expect(Object.keys(distributionRelationships), field.id).toContain(
        field.member
      )
    }
  })

  test('Should limit each text answer as the contract does', () => {
    const limitOf = (member) => distributionAttributes[member].maxLength
    const text = (member) =>
      fields.find(
        ({ field }) => field.member === member && field.type !== 'radios'
      ).field

    expect(text('name').maxLength).toBe(limitOf('name'))
    expect(text('description').maxLength).toBe(limitOf('description'))
    expect(text('versionNumber').maxLength).toBe(limitOf('versionNumber'))
    expect(text('topicName').maxLength).toBe(limitOf('topicName'))
    expect(schemas.WebAddress.maxLength).toBe(2048)
    expect(distributionAttributes.brokerReference.maxLength).toBe(2048)
  })

  test('Should give the limit on distributions that the contract gives', () => {
    const conflict =
      openApi.paths['/v1/data-assets/{dataAssetIdentifier}/distributions'].post
        .responses['409'].description

    expect(distributionsFull).toBe(
      `A data asset can have up to ${maxDistributions} distributions`
    )
    expect(conflict).toContain(distributionsFull)
  })

  test('Should ask only for what the contract lets a data asset include', () => {
    const allowed = new RegExp(
      openApi.components.parameters.IncludeDataAsset.schema.pattern
    )

    expect(summaryInclude).toBe('distributions,distributions.dataService')
    expect(allowed.test(summaryInclude)).toBe(true)
    expect(allowed.test(distributionsInclude)).toBe(true)
  })

  test('Should only name codes of the API the UI knows how to show', () => {
    for (const code of [
      'DISTRIBUTION_NAME_IN_USE',
      'LIST_FULL',
      'DEPRECATED_CANNOT_ADD_DISTRIBUTION',
      'DEPRECATED_MUST_STAY_COMPLETE',
      'UNKNOWN_DATA_SERVICE',
      'NEGATIVE_BYTE_SIZE',
      'INVALID_URI',
      'TITLE_NAME_IN_USE'
    ]) {
      expect(Object.hasOwn(errorTable, code), code).toBe(true)
    }
  })

  test('Should save each distribution page with PATCH on the distribution, and the others as their own page says', () => {
    const [add, , ...rest] = distributionQuestions
    const identifier = 'DA11111'
    const resolved = (question) =>
      question.resolve({
        data: {
          attributes: { titleName: 'Example' },
          relationships: {
            distributions: { data: [{ type: 'distributions', id }] }
          }
        },
        included: new Map([
          [
            `distributions:${id}`,
            { type: 'distributions', id, attributes: { name: 'Example API' } }
          ]
        ]),
        params: { distributionId: id }
      })

    expect(add.save(identifier)).toMatchObject({
      method: 'post',
      path: '/v1/data-assets/DA11111/distributions',
      type: 'distributions',
      leavesOutBlanks: true
    })
    for (const question of rest) {
      const { save, path } = resolved(question)

      expect(path.startsWith(`distributions/${id}/`), path).toBe(true)
      expect(save(identifier).type, path).toMatch(
        /^(distributions|dataServices)$/
      )
    }
    expect(
      resolved(distributionQuestions.at(-1)).save(identifier)
    ).toMatchObject({ method: 'delete', id })
  })
})

describe('The steps of adding a distribution (UI-PAGES.md section 5.7)', () => {
  const params = { distributionId: id }

  test('Should ask the questions in the order the plan gives, with the data service and then the version and size last', () => {
    expect(questionOrder).toEqual([
      'type',
      'access-method',
      'format',
      'authentication',
      'licence',
      'addresses',
      'data-service',
      'version-and-size'
    ])
  })

  test('Should lead only to pages that are registered, with an ID in braces', () => {
    const registered = new Set(managePages.map(({ path }) => path))
    const slugs = ['name', ...questionOrder, 'add-data-service']

    for (const slug of slugs) {
      const { previous, next } = stepsFor(slug)
      const found = [
        previous({ isAdding: true, params }),
        next({ isAdding: true, params, answers: {} })
      ].filter(Boolean)

      for (const step of found) {
        expect(registered.has(step.path), `${slug}: ${step.path}`).toBe(true)
        expect(step.params).toEqual(params)
      }
    }
  })

  test('Should start from the page that adds, for the distribution it made, and have nothing before it', () => {
    expect(addSteps.previous()).toBeNull()
    expect(addSteps.next({ saved: { data: { id } } })).toEqual({
      path: 'distributions/{distributionId}/type',
      params: { distributionId: id },
      isAdding: true
    })
  })

  test('Should have no step after the last question, none before the name, and none at all when not adding, except to add a data service', () => {
    const last = stepsFor('version-and-size')
    const name = stepsFor('name')
    const type = stepsFor('type')

    expect(last.next({ isAdding: true, params, answers: {} })).toBeNull()
    expect(name.previous({ isAdding: true, params })).toBeNull()
    expect(type.previous({ isAdding: false, params })).toBeNull()
    expect(type.next({ isAdding: false, params, answers: {} })).toBeNull()
    expect(
      stepsFor('add-data-service').previous({ isAdding: false, params }).path
    ).toBe('distributions/{distributionId}/data-service')
    expect(
      stepsFor('data-service').next({
        isAdding: false,
        params,
        answers: { dataService: 'new' }
      }).path
    ).toBe('distributions/{distributionId}/add-data-service')
  })

  test('Should go on after adding a data service to what comes after the question that asked for it', () => {
    expect(
      stepsFor('add-data-service').next({ isAdding: true, params, answers: {} })
        .path
    ).toBe('distributions/{distributionId}/version-and-size')
    expect(
      stepsFor('add-data-service').next({
        isAdding: false,
        params,
        answers: {}
      })
    ).toBeNull()
  })
})
