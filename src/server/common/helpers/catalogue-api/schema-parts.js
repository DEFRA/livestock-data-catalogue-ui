import Joi from 'joi'

export const maxCodeLength = 64
export const maxListLength = 1000
export const maxNameLength = 200
export const maxPointerLength = 1000
export const maxCount = 100000000

export const maxDescriptionText = 2000
export const maxAddressLength = 2048
export const maxPersonNameLength = 256
export const maxEmailLength = 320

export const errorCodePattern = /^[A-Z][A-Z0-9_]*$/
export const looseCodePattern = /^[A-Za-z0-9_-]{1,64}$/
const resourceTypePattern = /^[A-Za-z]{1,64}$/

export const uuid = Joi.string().guid()
const resourceType = Joi.string().pattern(resourceTypePattern)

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

export const returnedToDraftMeta = Joi.object({
  returnedToDraft: Joi.boolean().required()
})
  .unknown(true)
  .required()
