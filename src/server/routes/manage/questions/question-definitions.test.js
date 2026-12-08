import {
  materialMembers,
  savingSeenAtOnce,
  savingTakesItOut
} from '#/server/common/content/material-members.js'
import { referenceLists } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { openApi } from '#/test-helpers/openapi.js'
import { managePages } from '../manage-pages.js'
import { sections } from '../manage-sections.js'
import { kindOf } from './fields/field-kinds.js'
import { peopleList } from './fields/choice-field.js'
import { questions } from './definitions/index.js'
import { noticeFor } from './question-notice.js'

/**
 * The question definitions (UI-PAGES.md section 5.5) agree with the registry of
 * manage pages, the table of sections and the pinned contract, so a page can't
 * ask for a member the API doesn't have, and none is left unlinked.
 */

const update = openApi.components.schemas.DataAssetUpdateRequest.properties.data
const attributeMembers = Object.keys(update.properties.attributes.properties)
const relationshipMembers = Object.keys(
  update.properties.relationships.properties
)
const wordsOfAMessage = /^[A-Z“]/
const readOnlyMembers = [
  'publicationState',
  'organisation',
  'metadataDate',
  'acceptanceDate',
  'deletionDate',
  'distributions',
  'governanceAssignments',
  'custodians',
  'dataAssetRelationships'
]

describe('The question definitions', () => {
  const fields = questions.flatMap((question) =>
    question.fields.map((field) => ({ question, field }))
  )

  test('Should be registered as the pages of U15, and every built page of U15 should be defined', () => {
    const registered = managePages
      .filter(({ pullRequest }) => pullRequest === 'U15')
      .map(({ path }) => path)
    const built = managePages
      .filter(({ pullRequest, isBuilt }) => pullRequest === 'U15' && isBuilt)
      .map(({ path }) => path)

    for (const { path } of questions) {
      expect(registered, path).toContain(path)
    }
    expect(questions.map(({ path }) => path).sort()).toEqual(built.sort())
  })

  test('Should have a unique address, which is a section and a page, and return to a section that exists', () => {
    const paths = questions.map(({ path }) => path)

    expect(new Set(paths).size).toBe(paths.length)
    for (const { path, section } of questions) {
      expect(path.startsWith(`${section}/`), path).toBe(true)
      expect(
        sections.some((entry) => entry.path === section),
        path
      ).toBe(true)
    }
  })

  test('Should ask only for members of a data asset that the API accepts, never one the service sets or another address changes', () => {
    for (const { question, field } of fields) {
      const members =
        kindOf(field).pointers(field)[0].split('/')[2] === 'relationships'
          ? relationshipMembers
          : attributeMembers

      expect(members, `${question.path} ${field.member}`).toContain(
        field.member
      )
      expect(readOnlyMembers).not.toContain(field.member)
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

  test('Should end the heading or the label of an optional question with "(optional)", as the hints and labels rules ask, and never a required one', () => {
    for (const { question, field } of fields) {
      const isMarked = [question.heading, field.label]
        .filter(Boolean)
        .some((name) => name.endsWith('(optional)'))
      const isOptional = !field.isRequired

      if (['text', 'date', 'frequency'].includes(field.type)) {
        expect(isMarked, `${question.path} ${field.id}`).toBe(isOptional)
      }
    }
  })

  test('Should offer choices from a list the UI knows, or from the people', () => {
    for (const { field } of fields.filter(({ field }) =>
      ['radios', 'checkboxes'].includes(field.type)
    )) {
      expect(
        field.list === peopleList || Object.hasOwn(referenceLists, field.list),
        field.id
      ).toBe(true)
    }
  })

  test('Should work out the id of a field from its member, and whether it is required from its REQUIRED message, so a definition says each once', () => {
    for (const { question, field } of fields) {
      const label = `${question.path} ${field.member}`

      expect(field.id, label).toBe(field.member)
      expect(field.isRequired, label).toBe(
        Object.hasOwn(field.messages ?? {}, 'REQUIRED')
      )
    }
    const byMember = Object.fromEntries(
      fields.map(({ field }) => [field.member, field.isRequired])
    )
    expect(byMember).toMatchObject({
      titleName: true,
      versionNumber: false,
      validFromDate: true,
      validToDate: false,
      coverageStartDate: false,
      reviewFrequencyMonthQuantity: false,
      creator: true
    })
  })

  test('Should name a list once for a choice, which is also the type of its records, and need no other drawing than its type', () => {
    for (const { field } of fields) {
      expect(field, field.member).not.toHaveProperty('resourceType')
      expect(field, field.member).not.toHaveProperty('source')
      if (field.type !== 'text') {
        expect(field, field.member).not.toHaveProperty('control')
      }
    }
  })

  test('Should save each member once on a page, and every member the UI treats as material is one the contract has', () => {
    for (const { question } of fields) {
      const members = question.fields.map(({ member }) => member)

      expect(new Set(members).size, question.path).toBe(members.length)
      expect(members.length, question.path).toBeGreaterThan(0)
    }
    for (const member of materialMembers) {
      expect([...attributeMembers, ...relationshipMembers], member).toContain(
        member
      )
    }
  })

  test('Should warn on a published data asset exactly where the contract marks the answers x-material, and say it plainly where it does not (UD15)', () => {
    const marked = new Set(
      ['DataAssetAttributes', 'DataAssetRelationships'].flatMap((name) =>
        Object.entries(openApi.components.schemas[name].properties)
          .filter(([, schema]) => schema['x-material'] === true)
          .map(([member]) => member)
      )
    )

    for (const { fields: asked, path } of questions) {
      const materialLabels = asked
        .filter(({ member }) => marked.has(member))
        .map(({ label, question }) => label ?? question)
      const { warning, inset } = noticeFor('PUBLISHED', asked)

      if (materialLabels.length === 0) {
        expect(inset, path).toBe(savingSeenAtOnce)
        expect(warning, path).toBeNull()
      } else if (materialLabels.length === asked.length) {
        expect(warning, path).toBe(savingTakesItOut)
      } else {
        expect(warning, path).toContain(`“${materialLabels[0]}”`)
      }
    }
  })
})
