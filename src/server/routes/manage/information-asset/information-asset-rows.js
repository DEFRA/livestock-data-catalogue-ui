import {
  relatedId,
  relatedResource
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { nameOfCode, shownRow } from '../sections/answer-rows.js'
import {
  choosePage,
  informationAssetMember
} from './information-asset-words.js'

const missingText = 'Select the information asset that governs this data asset'

export function informationAssetRows({ data, included, names, answerRow }) {
  const record = relatedResource(data, informationAssetMember, included)

  return [
    answerRow({
      key: 'Information asset',
      value: record?.attributes?.name,
      question: choosePage,
      hiddenText: 'information asset',
      members: [informationAssetMember],
      isRequired: true,
      missingText
    }),
    shownRow(
      'Security classification',
      nameOfCode(
        names.securityClassifications,
        record ? relatedId(record, 'securityClassification') : null
      )
    ),
    shownRow('Retention period', record?.attributes?.retentionPeriodDescription)
  ]
}
