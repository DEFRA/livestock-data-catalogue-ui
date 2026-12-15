import Joi from 'joi'

import {
  errorCodePattern,
  maxAddressLength,
  maxCodeLength,
  maxCount,
  maxListLength,
  maxPersonNameLength
} from './schema-parts.js'

const memberPattern = /^[A-Za-z][A-Za-z0-9]*$/
export const systemRoleCode = 'SYSTEM'
const notApplicable = 'notApplicable'
const maxDateTimeLength = 40
const maxItemNameLength = maxAddressLength

const changeText = Joi.string().allow('').max(maxAddressLength)
const changeValue = Joi.alternatives()
  .try(
    changeText,
    Joi.number(),
    Joi.boolean(),
    Joi.array().items(changeText).max(maxListLength)
  )
  .allow(null)
  .required()

const attributeChange = Joi.object({
  attributeName: Joi.string()
    .pattern(memberPattern)
    .max(maxCodeLength)
    .required(),
  previousValue: changeValue,
  newValue: changeValue
}).unknown(true)

const itemChange = Joi.object({
  memberName: Joi.string().pattern(memberPattern).max(maxCodeLength).required(),
  changeKindCode: Joi.string()
    .pattern(errorCodePattern)
    .max(maxCodeLength)
    .required(),
  itemName: Joi.string().allow('').max(maxItemNameLength).required(),
  attributeChanges: Joi.array().items(attributeChange).max(maxListLength)
}).unknown(true)

const change = Joi.object({
  type: Joi.string().valid('dataAssetChanges').required(),
  id: Joi.string().guid().required(),
  attributes: Joi.object({
    changeTypeCode: Joi.string()
      .pattern(errorCodePattern)
      .max(maxCodeLength)
      .required(),
    madeByRoleCode: Joi.string()
      .pattern(errorCodePattern)
      .max(maxCodeLength)
      .required(),
    madeByName: Joi.string()
      .allow('')
      .max(maxPersonNameLength)
      .allow(null)
      .required(),
    attributeChanges: Joi.array()
      .items(attributeChange)
      .max(maxListLength)
      .required(),
    itemChanges: Joi.array().items(itemChange).max(maxListLength).required()
  })
    .unknown(true)
    .required(),
  meta: Joi.object({
    systemCreatedDateTime: Joi.string().max(maxDateTimeLength).required(),
    madeByDirectoryStatus: Joi.string()
      .valid('found', 'notFound', 'unavailable', notApplicable)
      .required()
  })
    .unknown(true)
    .required()
})
  .unknown(true)
  .custom((entry, helpers) =>
    (entry.attributes.madeByRoleCode === systemRoleCode) ===
    (entry.meta.madeByDirectoryStatus === notApplicable)
      ? entry
      : helpers.error('change.attribution')
  )
  .messages({
    'change.attribution':
      'The directory status notApplicable goes with the role SYSTEM, and only with it'
  })

export const dataAssetChangeListDocument = Joi.object({
  data: Joi.array().items(change).max(maxListLength).required(),
  meta: Joi.object({
    total: Joi.number().integer().min(0).max(maxCount).required(),
    page: Joi.object({
      number: Joi.number().integer().min(1).max(maxCount).required(),
      totalPages: Joi.number().integer().min(0).max(maxCount).required()
    })
      .unknown(true)
      .required()
  })
    .unknown(true)
    .required()
}).unknown(true)
