import {
  isMaterialMember,
  materialMembers
} from '#/server/common/content/material-members.js'
import {
  errorKinds,
  errorTable
} from '#/server/common/helpers/catalogue-api/errors.js'
import { referenceLists } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { httpsAddressPattern } from '#/server/common/helpers/forms/form-checks.js'
import { openApi } from '#/test-helpers/openapi.js'
import { managePages } from '../manage-pages.js'
import { sections } from '../manage-sections.js'
import { kindOf } from '../questions/fields/field-kinds.js'
import { maxAddressLength } from '../questions/fields/address-field.js'
import { relatedQuestions } from './related-questions.js'
import {
  addPage,
  dataAssetPage,
  maxRelationships,
  relationshipsFull,
  relationshipsInclude,
  removePage,
  section,
  webAddressPage
} from './related-words.js'

/**
 * The definitions of the related resource pages (UI-PAGES.md section 5.9)
 * agree with the registry of manage pages, the table of sections and the
 * pinned contract, so a page can't ask for a member the API doesn't have, none
 * is left unlinked, and every error the API can give for adding one is handled.
 */

const schemas = openApi.components.schemas
const relationship = schemas.DataAssetRelationship.properties
const attributes = relationship.attributes.properties
const relationships = relationship.relationships.properties
const wordsOfAMessage = /^[A-Z“]/
const byPath = Object.fromEntries(
  relatedQuestions.map((question) => [question.path, question])
)
const fields = relatedQuestions.flatMap((question) =>
  question.fields.map((field) => ({ question, field }))
)

describe('The related resource question definitions', () => {
  test('Should be registered as the pages of U18, built, and every page of related resources should be defined', () => {
    const registered = managePages.filter(
      ({ pullRequest, path }) =>
        pullRequest === 'U18' && path.startsWith(`${section}/`)
    )

    expect(registered.every(({ isBuilt }) => isBuilt)).toBe(true)
    expect(relatedQuestions.map(({ path }) => path).sort()).toEqual(
      registered.map(({ path }) => path).sort()
    )
    expect(Object.keys(byPath).sort()).toEqual(
      [addPage, dataAssetPage, webAddressPage, removePage].sort()
    )
  })

  test('Should return to the related resources section, which is built and reads the relationships with their targets and the relationship types', () => {
    const entry = sections.find(({ path }) => path === section)

    expect(entry.isBuilt).toBe(true)
    expect(entry.isOptional).toBe(true)
    expect(entry.summary.include).toBe(relationshipsInclude)
    expect(entry.summary.listNames).toEqual(['relationshipTypes'])
    expect(Object.hasOwn(referenceLists, 'relationshipTypes')).toBe(true)
    for (const question of relatedQuestions) {
      expect(question.section).toBe(section)
      expect(question.path.startsWith(`${section}/`)).toBe(true)
    }
  })

  test('Should save only members of a relationship that the API accepts', () => {
    for (const { question, field } of fields) {
      if (question.path === addPage || field.member === 'confirm') {
        continue
      }
      const pointer = kindOf(field).pointers(field)[0]
      const members = pointer.includes('/relationships/')
        ? relationships
        : attributes

      expect(
        Object.keys(members),
        `${question.path} ${field.member}`
      ).toContain(field.member)
    }
    expect(
      schemas.DataAssetRelationshipCreateRequest.properties.data.properties
        .attributes
    ).toBeDefined()
  })

  test('Should say every field is about the data asset`s related resources, which are not material changes (UD15)', () => {
    for (const { question, field } of fields) {
      expect(field.changes, `${question.path} ${field.id}`).toBe(
        'dataAssetRelationships'
      )
    }
    expect(isMaterialMember('dataAssetRelationships')).toBe(false)
    expect(materialMembers.has('dataAssetRelationships')).toBe(false)
    expect(
      schemas.DataAssetRelationships.properties.dataAssetRelationships[
        'x-material'
      ]
    ).toBeUndefined()
  })

  test('Should keep the limits the contract has: 2,048 characters for an address, 2,000 for a description, and 100 related resources', () => {
    const [address, description] = byPath[webAddressPage].fields

    expect(maxAddressLength).toBe(attributes.targetResourceIdentifier.maxLength)
    expect(address.messages.TOO_LONG).toBe(
      'Web address must be 2,048 characters or fewer'
    )
    expect(description.maxLength).toBe(attributes.description.maxLength)
    expect(maxRelationships).toBe(100)
    expect(relationshipsFull).toBe(
      'A data asset can have up to 100 related resources'
    )
    expect(
      openApi.paths[
        '/v1/data-assets/{dataAssetIdentifier}/data-asset-relationships'
      ].post.responses['409'].description
    ).toContain('A data asset can have up to 100 related resources')
  })

  test('Should keep the https rule the pinned contract has for an address outside the catalogue, so the UI refuses what the API refuses and no more', () => {
    const contractPattern = attributes.targetResourceIdentifier.pattern
    const [, httpsAlternative] = /^\^\(DA\[[^\]]+\]\{5\}\|(.+)\)\$$/.exec(
      contractPattern
    )

    expect(httpsAddressPattern.source).toBe(
      new RegExp(`^${httpsAlternative}$`).source
    )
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
      for (const { text } of Object.values(question.pageMessages ?? {})) {
        expect(text, label).toMatch(wordsOfAMessage)
        expect(text.endsWith('.'), label).toBe(false)
      }
      if (field.hint) {
        expect(field.hint.endsWith('.'), label).toBe(false)
      }
    }
  })

  test('Should end the label of an optional answer with "(optional)", and never a required one', () => {
    for (const { question, field } of fields) {
      if (['text', 'address'].includes(field.type)) {
        expect(
          [question.heading, field.label].some((name) =>
            name?.endsWith('(optional)')
          ),
          `${question.path} ${field.id}`
        ).toBe(!field.isRequired)
      }
    }
  })

  test('Should name every list it offers, which the UI knows, or be the results of a search', () => {
    for (const { field } of fields.filter(({ field }) =>
      ['radios', 'checkboxes'].includes(field.type)
    )) {
      expect(Object.hasOwn(referenceLists, field.list), field.id).toBe(true)
    }
    const searched = fields.filter(({ field }) => field.type === 'searched')
    expect(searched.map(({ question }) => question.path)).toEqual([
      dataAssetPage
    ])
    expect(byPath[dataAssetPage].search.fieldId).toBe(searched[0].field.id)
  })

  test('Should handle every error the contract gives for adding a relationship, by a message or a page, or leave it to the problem page when only a defect in the UI could cause it', () => {
    const codes =
      openApi.paths[
        '/v1/data-assets/{dataAssetIdentifier}/data-asset-relationships'
      ].post
    const given = Object.values(codes.responses).flatMap(
      (response) => response['x-error-codes'] ?? []
    )
    const messages = relatedQuestions
      .filter(({ path }) => path === dataAssetPage || path === webAddressPage)
      .map(({ pageMessages, refusals }) => ({
        ...Object.fromEntries(
          Object.keys(pageMessages).map((c) => [c, 'message'])
        ),
        ...Object.fromEntries(Object.keys(refusals).map((c) => [c, 'page']))
      }))
    const handledByBoth = [
      'RELATIONSHIP_ALREADY_RECORDED',
      'LIST_FULL',
      'UNKNOWN_CODE'
    ]

    for (const code of handledByBoth) {
      expect(given, code).toContain(code)
      for (const handled of messages) {
        expect(Object.keys(handled), code).toContain(code)
      }
    }
    expect(Object.keys(messages[0])).toContain('UNKNOWN_DATA_ASSET')
    expect(Object.keys(messages[0])).toContain('RELATED_TO_ITSELF')
    expect(Object.keys(messages[1])).toContain('INVALID_RELATIONSHIP_TARGET')
    // The framework answers these on every page. INVALID_FORMAT is for a code
    // that doesn't look like one, and the UI sends only a type it has offered,
    // so only a defect could cause it
    const answeredByFramework = [
      'RETIRED_IS_READ_ONLY',
      'REQUIRED',
      'TOO_LONG',
      'NOT_FOUND',
      'INVALID_FORMAT'
    ]
    for (const code of given) {
      const isDefect = errorTable[code]?.kind === errorKinds.problem
      const isHandled = messages.some((handled) => Object.hasOwn(handled, code))
      expect(
        isDefect || isHandled || answeredByFramework.includes(code),
        code
      ).toBe(true)
    }
  })

  test('Should lead from the first page to the page for the answer, and back from each to the first', () => {
    const add = byPath[addPage]

    expect(add.steps.next({ answers: { isInCatalogue: 'yes' } })).toEqual({
      path: dataAssetPage
    })
    expect(add.steps.next({ answers: { isInCatalogue: 'no' } })).toEqual({
      path: webAddressPage
    })
    expect(add.steps.previous()).toBeNull()
    for (const path of [dataAssetPage, webAddressPage]) {
      expect(byPath[path].steps.previous()).toEqual({ path: addPage })
      expect(byPath[path].steps.next()).toBeNull()
    }
    expect(add.isSaveNeeded()).toBe(false)
  })

  test('Should say a field is required from its REQUIRED message, once', () => {
    for (const { field } of fields) {
      expect(field.isRequired, field.id).toBe(
        Object.hasOwn(field.messages ?? {}, 'REQUIRED')
      )
    }
  })

  test('Should address the remove page by the ID of the relationship, a UUID', () => {
    expect(removePage).toBe('related-resources/{relationshipId}/remove')
    expect(byPath[removePage].include).toBe(relationshipsInclude)
  })
})
