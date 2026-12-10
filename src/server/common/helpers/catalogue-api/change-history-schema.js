import Joi from 'joi'

import {
  errorCodePattern,
  maxAddressLength,
  maxCodeLength,
  maxCount,
  maxListLength,
  maxPersonNameLength
} from './schema-parts.js'

/**
 * The answer to GET /v1/data-assets/{identifier}/changes (UD5): a page of the
 * data asset's change history, newest first. A schema checks only what the page
 * reads and bounds the text the page writes into markup, so a value the UI would
 * have to guess at is refused: the page then shows the problem page.
 *
 * The codes (the kind of change, the role, the kind of item change) are checked
 * for their shape only, and the page says them in words made from the code, so a
 * code the backend adds later still reads, and never breaks the page.
 */

const memberPattern = /^[A-Za-z][A-Za-z0-9]*$/
// The role of a change the service made itself, which has no person to look up
// in the directory (`madeByDirectoryStatus` is then `notApplicable`)
export const systemRoleCode = 'SYSTEM'
const notApplicable = 'notApplicable'
const maxDateTimeLength = 40
// A person's name and the role, or an organisation's, as the API writes an item
const maxItemNameLength = maxAddressLength

// A value as shown in the history: text, a number, yes or no, a list of text, or
// nothing. Text is never cut short by the API, so the longest is a description
// or an address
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
    // A name comes from Microsoft Entra ID, whose display name is at most 256
    // characters, not from the data model's rule for names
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
  // `notApplicable` (no person to look up) goes with the role SYSTEM and only
  // with it. An entry that says otherwise is refused, so the page never shows
  // a person's change as the service's, or the service's as a person's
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

/**
 * A page of a data asset's change history, newest first, with the total and the
 * number of pages.
 */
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
