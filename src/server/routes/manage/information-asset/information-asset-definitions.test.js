import { materialMembers } from '#/server/common/content/material-members.js'
import { errorTable } from '#/server/common/helpers/catalogue-api/errors.js'
import { referenceLists } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { openApi } from '#/test-helpers/openapi.js'
import { managePages } from '../manage-pages.js'
import { sections } from '../manage-sections.js'
import { informationAssetsList } from '../questions/fields/choice-field.js'
import { kindOf } from '../questions/fields/field-kinds.js'
import { informationAssetQuestions } from './information-asset-questions.js'
import {
  addPage,
  choosePage,
  informationAssetMember,
  newInformationAssetValue,
  section
} from './information-asset-words.js'

/**
 * The definitions of the information asset pages (UI-PAGES.md section 5.8)
 * agree with the registry of manage pages, the table of sections and the pinned
 * contract, so a page can't ask for a member the API doesn't have, none is left
 * unlinked, and the steps lead to pages that exist.
 */

const schemas = openApi.components.schemas
const updateRelationships =
  schemas.DataAssetUpdateRequest.properties.data.properties.relationships
    .properties
const informationAssetAttributes =
  schemas.InformationAsset.properties.attributes.properties
const informationAssetRelationships =
  schemas.InformationAsset.properties.relationships.properties
const wordsOfAMessage = /^[A-Z“]/

const fields = informationAssetQuestions.flatMap((question) =>
  question.fields.map((field) => ({ question, field }))
)

describe('The information asset question definitions', () => {
  test('Should be registered as the pages of U18, built, and every page the information asset has should be defined', () => {
    const registered = managePages.filter(
      ({ pullRequest, path }) =>
        pullRequest === 'U18' && path.startsWith(`${section}/`)
    )

    expect(registered.every(({ isBuilt }) => isBuilt)).toBe(true)
    expect(informationAssetQuestions.map(({ path }) => path).sort()).toEqual(
      registered.map(({ path }) => path).sort()
    )
  })

  test('Should return to the information asset section, which is built and has its own summary', () => {
    const entry = sections.find(({ path }) => path === section)

    expect(entry.isBuilt).toBe(true)
    expect(entry.summary.include).toBe('informationAsset')
    expect(entry.summary.listNames).toEqual(['securityClassifications'])
    for (const question of informationAssetQuestions) {
      expect(question.section).toBe(section)
      expect(question.path.startsWith(`${section}/`)).toBe(true)
    }
  })

  test('Should choose from the information assets, and save only the data asset`s informationAsset, which the API accepts and marks material (UD15)', () => {
    const [choose] = informationAssetQuestions
    const [field] = choose.fields

    expect(choose.path).toBe(choosePage)
    expect(field.member).toBe(informationAssetMember)
    expect(field.list).toBe(informationAssetsList)
    expect(kindOf(field).pointers(field)[0]).toBe(
      '/data/relationships/informationAsset'
    )
    expect(Object.keys(updateRelationships)).toContain(informationAssetMember)
    expect(
      schemas.DataAssetRelationships.properties[informationAssetMember][
        'x-material'
      ]
    ).toBe(true)
    expect(materialMembers.has(informationAssetMember)).toBe(true)
  })

  test('Should add an information asset with only members the API accepts for one, each saying it changes the data asset`s informationAsset', () => {
    const add = informationAssetQuestions.find(({ path }) => path === addPage)

    expect(add.fields.map(({ member }) => member)).toEqual([
      'name',
      'securityClassification',
      'retentionPeriodDescription'
    ])
    for (const { member } of add.fields) {
      expect(
        [
          ...Object.keys(informationAssetAttributes),
          ...Object.keys(informationAssetRelationships)
        ],
        member
      ).toContain(member)
    }
    for (const field of add.fields) {
      expect(field.changes, field.member).toBe(informationAssetMember)
    }
    expect(add.hasSavedAnswers).toBe(false)
  })

  test('Should limit the name and the retention period as the contract does', () => {
    const add = informationAssetQuestions.find(({ path }) => path === addPage)
    const byMember = Object.fromEntries(
      add.fields.map((field) => [field.member, field])
    )

    expect(byMember.name.maxLength).toBe(
      informationAssetAttributes.name.maxLength
    )
    expect(byMember.retentionPeriodDescription.maxLength).toBe(
      informationAssetAttributes.retentionPeriodDescription.maxLength
    )
  })

  test('Should name every list it offers, which the UI knows', () => {
    for (const { field } of fields.filter(({ field }) =>
      ['radios', 'checkboxes'].includes(field.type)
    )) {
      expect(
        field.list === informationAssetsList ||
          Object.hasOwn(referenceLists, field.list),
        field.id
      ).toBe(true)
    }
  })

  test('Should give each field the words its kind needs, in plain sentences with no full stop, and a message for each API code it can show', () => {
    for (const { question, field } of fields) {
      const label = `${question.path} ${field.id}`

      expect(question.heading, label).toBeTruthy()
      expect(field.question ?? field.label, label).toBeTruthy()
      for (const [code, message] of Object.entries(field.messages ?? {})) {
        expect(message, label).toMatch(wordsOfAMessage)
        expect(message.endsWith('.'), label).toBe(false)
        expect(
          ['REQUIRED', 'TOO_LONG'].includes(code) ||
            Object.hasOwn(errorTable, code),
          `${label} ${code}`
        ).toBe(true)
      }
      if (field.hint) {
        expect(field.hint.endsWith('.'), label).toBe(false)
      }
    }
  })

  test('Should say a field is required from its REQUIRED message, once', () => {
    for (const { field } of fields) {
      expect(field.isRequired, field.id).toBe(
        Object.hasOwn(field.messages ?? {}, 'REQUIRED')
      )
    }
  })

  test('Should lead from the choice to the page that adds one, only when the user chose to add one, and back from it to the choice', () => {
    const [choose, add] = informationAssetQuestions

    expect(
      choose.steps.next({
        answers: { [informationAssetMember]: newInformationAssetValue }
      })
    ).toEqual({ path: addPage })
    expect(
      choose.steps.next({ answers: { [informationAssetMember]: 'x' } })
    ).toBeNull()
    expect(choose.steps.previous()).toBeNull()
    expect(add.steps.previous({ isAdding: false })).toEqual({
      path: choosePage
    })
    expect(add.steps.previous({ isAdding: true })).toBeNull()
    expect(choose.skipTo({ choices: { informationAsset: [] } })).toEqual({
      path: addPage,
      isAdding: true
    })
    expect(choose.skipTo({ choices: { informationAsset: [{}] } })).toBeNull()
    expect(add.steps.next()).toBeNull()
    expect(
      choose.isSaveNeeded({
        [informationAssetMember]: newInformationAssetValue
      })
    ).toBe(false)
    expect(choose.isSaveNeeded({ [informationAssetMember]: 'x' })).toBe(true)
  })
})
