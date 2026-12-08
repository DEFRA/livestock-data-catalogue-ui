import Joi from 'joi'

/**
 * What the schemas of the API's responses share (UD5): the limits the contract
 * gives, the shape of a resource, and the pieces most documents are made of.
 * `response-schemas.js` has the schemas the pages read, which also re-exports
 * the change documents and the administration documents.
 */

export const maxCodeLength = 64
export const maxListLength = 1000
// A name is at most 200 characters (the data model's rule for names)
export const maxNameLength = 200
// A JSON pointer or a meta member in an error
export const maxPointerLength = 1000
// Facet and page counts are whole numbers; a total past this is a mistake
export const maxCount = 100000000

// Longest values the contract gives for what the pages show: names and titles
// 200, descriptions 2,000, addresses 2,048 characters. The contract gives no
// limit for a person's name or email address, which Microsoft Entra ID gives (a
// display name is at most 256 characters, an email address 320)
export const maxDescriptionText = 2000
export const maxAddressLength = 2048
export const maxPersonNameLength = 256
export const maxEmailLength = 320

export const errorCodePattern = /^[A-Z][A-Z0-9_]*$/
// Looser than a path's reference code: it also reads a role such as DataSteward
export const looseCodePattern = /^[A-Za-z0-9_-]{1,64}$/
const resourceTypePattern = /^[A-Za-z]{1,64}$/

export const uuid = Joi.string().guid()
const resourceType = Joi.string().pattern(resourceTypePattern)

// A resource the UI reads: its type and ID, and members it may use
export const resource = Joi.object({
  type: resourceType.required(),
  id: Joi.string().min(1).max(maxCodeLength).required(),
  attributes: Joi.object().unknown(true),
  relationships: Joi.object().unknown(true),
  meta: Joi.object().unknown(true),
  links: Joi.object().unknown(true)
}).unknown(true)

export const text = (max) => Joi.string().max(max)
export const name = text(maxNameLength)
export const description = text(maxDescriptionText)
export const address = text(maxAddressLength)

/**
 * What every change inside a data asset answers with: whether the change sent a
 * published data asset back to Draft. It is always there, so a response without
 * it is one the UI can't use.
 */
export const returnedToDraftMeta = Joi.object({
  returnedToDraft: Joi.boolean().required()
})
  .unknown(true)
  .required()
