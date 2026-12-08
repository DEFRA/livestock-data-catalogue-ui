import Joi from 'joi'

import { name, resource, returnedToDraftMeta, uuid } from './schema-parts.js'

/**
 * The answers to a change inside the catalogue (UD5): each has the record the
 * API saved, and, for a change inside a data asset, `meta.returnedToDraft`,
 * which says whether the change sent a published data asset back to Draft. The
 * data asset's own change document is in `response-schemas.js`, which builds on
 * the data asset document.
 */

/**
 * An assignment or a custodian the API has just added or changed (POST and
 * PATCH on a data asset's governance assignments and custodians, and its Data
 * Owner changes): the record, and `meta.returnedToDraft`.
 */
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

/**
 * A distribution the API has just added or changed (POST and PATCH on a data
 * asset's distributions): the distribution, and `meta.returnedToDraft`.
 */
export const distributionChangedDocument = Joi.object({
  data: resource
    .keys({
      type: Joi.string().valid('distributions').required(),
      id: uuid.required()
    })
    .required(),
  meta: returnedToDraftMeta
}).unknown(true)

/**
 * A relationship to another data asset or to a web address that the API has
 * just added (POST on a data asset's related resources): the relationship, and
 * `meta.returnedToDraft`.
 */
export const relationshipChangedDocument = Joi.object({
  data: resource
    .keys({
      type: Joi.string().valid('dataAssetRelationships').required(),
      id: uuid.required()
    })
    .required(),
  meta: returnedToDraftMeta
}).unknown(true)

/**
 * The answer to removing something from inside a data asset (DELETE on a
 * distribution): 200, not 204, with only `meta.returnedToDraft`.
 */
export const removedFromDataAssetDocument = Joi.object({
  meta: returnedToDraftMeta
}).unknown(true)

/**
 * The answer to an action on a data asset (POST
 * /v1/data-assets/{identifier}/publications, `/deprecations` and
 * `/retirements`): the change history entry that records it, with
 * `meta.returnedToDraft`. The UI reads the entry's ID, for the log, and nothing
 * else.
 */
export const dataAssetActionDocument = Joi.object({
  data: resource
    .keys({
      type: Joi.string().valid('dataAssetChanges').required(),
      id: uuid.required()
    })
    .required(),
  meta: returnedToDraftMeta
}).unknown(true)

/** The answer to publishing a data asset */
export const publishedDocument = dataAssetActionDocument

/**
 * A data service the API has just added (POST /v1/data-services): its ID,
 * which a distribution is linked to it by, and its title.
 */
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

/**
 * A keyword the API found or added (POST /v1/keywords): its ID, which a data
 * asset's keywords are saved by, and its name.
 */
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

/**
 * An information asset the API has just added (POST /v1/information-assets):
 * its ID, which a data asset is linked to it by, and its name.
 */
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
