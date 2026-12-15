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

function namesOf(names, codes) {
  return codes.map((code) => nameOfCode(names, code)).map((text) => ({ text }))
}

function personName(person) {
  return person ? describePerson(person) : nameNotAvailable
}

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
