import Joi from 'joi'

import { name, resource, returnedToDraftMeta, uuid } from './schema-parts.js'

export const governanceChangedDocument = Joi.object({
  data: resource
    .keys({
      type: Joi.string()
        .valid('dataAssetGovernanceAssignments', 'dataAssetCustodians')
        .required(),
      id: uuid.required()
    })
    .required(),
  meta: returnedToDraftMeta
}).unknown(true)

export const distributionChangedDocument = Joi.object({
  data: resource
    .keys({
      type: Joi.string().valid('distributions').required(),
      id: uuid.required()
    })
    .required(),
  meta: returnedToDraftMeta
}).unknown(true)

export const relationshipChangedDocument = Joi.object({
  data: resource
    .keys({
      type: Joi.string().valid('dataAssetRelationships').required(),
      id: uuid.required()
    })
    .required(),
  meta: returnedToDraftMeta
}).unknown(true)

export const removedFromDataAssetDocument = Joi.object({
  meta: returnedToDraftMeta
}).unknown(true)

export const dataAssetActionDocument = Joi.object({
  data: resource
    .keys({
      type: Joi.string().valid('dataAssetChanges').required(),
      id: uuid.required()
    })
    .required(),
  meta: returnedToDraftMeta
}).unknown(true)

export const dataServiceDocument = Joi.object({
  data: resource
    .keys({
      type: Joi.string().valid('dataServices').required(),
      id: uuid.required(),
      attributes: Joi.object({ titleName: name.min(1).required() })
        .unknown(true)
        .required()
    })
    .required()
}).unknown(true)

export const keywordDocument = Joi.object({
  data: resource
    .keys({
      type: Joi.string().valid('keywords').required(),
      id: uuid.required(),
      attributes: Joi.object({ name: name.min(1).required() })
        .unknown(true)
        .required()
    })
    .required()
}).unknown(true)

export const informationAssetDocument = Joi.object({
  data: resource
    .keys({
      type: Joi.string().valid('informationAssets').required(),
      id: uuid.required(),
      attributes: Joi.object({ name: name.min(1).required() })
        .unknown(true)
        .required()
    })
    .required()
}).unknown(true)
