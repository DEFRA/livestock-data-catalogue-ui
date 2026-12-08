import {
  relatedId,
  relatedIds,
  relatedResource
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { keywordItems } from '../../data-assets/data-asset-sections.js'
import {
  describePerson,
  nameNotAvailable
} from '../../data-assets/data-asset-people.js'
import { nameOfCode, shownRow } from './answer-rows.js'

/**
 * The rows of the sections that describe the data asset (UI-PAGES.md section
 * 5.4): about it, its categories, keywords and jurisdictions, its status and
 * who can access it. Each says which question changes it, and which members
 * that saves, for the warning on a published data asset (UD15).
 */

function namesOf(names, codes) {
  return codes.map((code) => nameOfCode(names, code)).map((text) => ({ text }))
}

function personName(person) {
  return person ? describePerson(person) : nameNotAvailable
}

/**
 * About the data asset. The owning organisation and the identifier have no
 * Change link: they never change (Q37).
 */
export function aboutRows({ data, included, names, answerRow }) {
  const organisation = relatedResource(data, 'organisation', included)

  return [
    answerRow({
      key: 'Title',
      value: data.attributes.titleName,
      question: 'about/title',
      hiddenText: 'title',
      members: ['titleName']
    }),
    answerRow({
      key: 'Description',
      value: data.attributes.description,
      question: 'about/description',
      hiddenText: 'description',
      members: ['description']
    }),
    shownRow(
      'Owning organisation',
      organisation?.attributes?.name ?? nameNotAvailable
    ),
    answerRow({
      key: 'Data asset type',
      value: nameOfCode(names.dataAssetTypes, relatedId(data, 'dataAssetType')),
      question: 'about/type',
      hiddenText: 'data asset type',
      members: ['dataAssetType'],
      isRequired: true,
      missingText: 'Select the type of data'
    }),
    answerRow({
      key: 'Domain',
      value: nameOfCode(names.domains, relatedId(data, 'domain')),
      question: 'about/domain',
      hiddenText: 'domain',
      members: ['domain'],
      isRequired: true,
      missingText: 'Select the domain'
    }),
    answerRow({
      key: 'Version',
      value: data.attributes.versionNumber,
      question: 'about/version',
      hiddenText: 'version',
      members: ['versionNumber']
    }),
    shownRow('Identifier', data.id)
  ]
}

export function classificationRows({ data, included, names, answerRow }) {
  return [
    answerRow({
      key: 'Categories',
      value: namesOf(names.categories, relatedIds(data, 'categories')),
      question: 'classification/categories',
      hiddenText: 'categories',
      members: ['categories'],
      isRequired: true,
      missingText: 'Select at least one category'
    }),
    answerRow({
      key: 'Keywords',
      value: keywordItems({ data, included }),
      question: 'classification/keywords',
      hiddenText: 'keywords',
      members: ['keywords'],
      isRequired: true,
      missingText: 'Enter at least one keyword'
    }),
    answerRow({
      key: 'Jurisdictions',
      value: namesOf(names.jurisdictions, relatedIds(data, 'jurisdictions')),
      question: 'classification/jurisdictions',
      hiddenText: 'jurisdictions',
      members: ['jurisdictions'],
      isRequired: true,
      missingText: 'Select at least one jurisdiction'
    })
  ]
}

export function statusRows({ data, names, answerRow }) {
  return [
    answerRow({
      key: 'Lifecycle state',
      value: nameOfCode(
        names.dataAssetLifecycleStates,
        relatedId(data, 'lifecycleState')
      ),
      question: 'status/lifecycle',
      members: ['lifecycleState'],
      isRequired: true,
      missingText: 'Select the stage the data asset is at',
      hiddenText: 'lifecycle state'
    }),
    answerRow({
      key: 'Update frequency',
      value: nameOfCode(
        names.updateFrequencies,
        relatedId(data, 'updateFrequency')
      ),
      question: 'status/update-frequency',
      hiddenText: 'update frequency',
      members: ['updateFrequency'],
      isRequired: true,
      missingText: 'Select how often the data is updated'
    })
  ]
}

export function accessRows({ data, included, answerRow }) {
  const creator = relatedResource(data, 'creator', included)
  const hasCreator = relatedId(data, 'creator') !== null

  return [
    answerRow({
      key: 'Access rights',
      value: data.attributes.accessRightsDescription,
      question: 'access-and-provenance/access-rights',
      hiddenText: 'access rights',
      members: ['accessRightsDescription'],
      isRequired: true,
      missingText: 'Enter who can access and use the data'
    }),
    answerRow({
      key: 'Provenance',
      value: data.attributes.provenanceDescription,
      question: 'access-and-provenance/provenance',
      hiddenText: 'provenance',
      members: ['provenanceDescription'],
      isRequired: true,
      missingText: 'Enter where the data comes from'
    }),
    answerRow({
      key: 'Creator',
      value: hasCreator ? personName(creator) : undefined,
      question: 'access-and-provenance/creator',
      hiddenText: 'creator',
      members: ['creator'],
      isRequired: true,
      missingText: 'Select who created the data'
    })
  ]
}
