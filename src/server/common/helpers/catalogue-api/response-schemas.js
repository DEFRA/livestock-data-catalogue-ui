import Joi from 'joi'

import {
  address,
  description,
  errorCodePattern,
  looseCodePattern,
  maxCodeLength,
  maxCount,
  maxEmailLength,
  maxListLength,
  maxNameLength,
  maxPersonNameLength,
  maxPointerLength,
  name,
  resource,
  returnedToDraftMeta,
  text,
  uuid
} from './schema-parts.js'
import { dataAssetIdentifierPattern } from './path-patterns.js'

/**
 * Joi checks on the parts of each API response the UI uses (UD5). A schema
 * checks only what the UI reads and lets other members through, so the backend
 * can add members without breaking the UI, and refuses anything the UI would
 * otherwise have to guess at.
 *
 * The limits and the shape of a resource are in `schema-parts.js`. The documents
 * for a change inside the catalogue (`change-schemas.js`) and for the
 * administration pages (`admin-schemas.js`) are re-exported from here, so a page
 * imports every schema from this file.
 */

export {
  dataAssetActionDocument,
  dataServiceDocument,
  distributionChangedDocument,
  governanceChangedDocument,
  informationAssetDocument,
  keywordDocument,
  publishedDocument,
  relationshipChangedDocument,
  removedFromDataAssetDocument
} from './change-schemas.js'
export { dataAssetChangeListDocument } from './change-history-schema.js'
export {
  deliveryGroupDocument,
  deliveryGroupListDocument,
  directoryUserListDocument,
  organisationDocument,
  organisationListDocument,
  personDocument,
  personListDocument
} from './admin-schemas.js'

const maxRoles = 10
// A failed check names this many members at most, so a large bad answer can't
// fill the log
const maxProblems = 10

const nextLink = Joi.string().max(2048).allow(null)

/**
 * GET /v1/me. The roles are checked against the catalogue's roles when they
 * are used, so a role added later never breaks the UI.
 */
export const signedInUserDocument = Joi.object({
  data: Joi.object({
    type: Joi.string().valid('signedInUsers').required(),
    id: uuid.required(),
    attributes: Joi.object({
      roles: Joi.array()
        .items(Joi.string().pattern(looseCodePattern))
        .min(1)
        .max(maxRoles)
        .required()
    })
      .unknown(true)
      .required(),
    relationships: Joi.object({
      person: Joi.object({
        data: Joi.object({
          type: Joi.string().valid('people').required(),
          id: uuid.required()
        })
          .unknown(true)
          .allow(null)
          .required()
      })
        .unknown(true)
        .required()
    })
      .unknown(true)
      .required()
  })
    .unknown(true)
    .required()
}).unknown(true)

/**
 * A list of resources, with the links the UI follows (UD24).
 */
export const listDocument = Joi.object({
  data: Joi.array().items(resource).max(maxListLength).required(),
  included: Joi.array().items(resource).max(maxListLength),
  links: Joi.object({ next: nextLink }).unknown(true),
  meta: Joi.object().unknown(true)
}).unknown(true)

// A reference value: its code is its ID, and it has a name
const referenceValueResource = resource.keys({
  id: Joi.string().pattern(looseCodePattern).required(),
  attributes: Joi.object({
    name: Joi.string().min(1).max(maxNameLength).required()
  })
    .unknown(true)
    .required()
})

/**
 * A reference list: each value has a code and a name.
 */
export const referenceListDocument = Joi.object({
  data: Joi.array().items(referenceValueResource).max(maxListLength).required()
}).unknown(true)

/**
 * One reference value, as the API sends it when it has been added (POST of
 * each of the 13 lists that take new values).
 */
export const referenceValueDocument = Joi.object({
  data: referenceValueResource.required()
}).unknown(true)

const dataAssetIdentifier = Joi.string().pattern(dataAssetIdentifierPattern)
const maxTitleLength = 200
const maxDescriptionLength = 2000

const facetValue = Joi.object({
  value: Joi.string().min(1).max(maxCodeLength).required(),
  name: Joi.string().min(1).max(maxNameLength).required(),
  count: Joi.number().integer().min(0).max(maxCount).required()
}).unknown(true)
const facetValues = Joi.array().items(facetValue).max(maxListLength)

// What every data asset the UI reads has: an identifier, a title and the
// description, which can't be longer than the data model allows
const dataAssetResource = resource.keys({
  type: Joi.string().valid('dataAssets').required(),
  id: dataAssetIdentifier.required(),
  attributes: Joi.object({
    titleName: Joi.string().min(1).max(maxTitleLength).required(),
    description: Joi.string().allow('').max(maxDescriptionLength)
  })
    .unknown(true)
    .required()
})

/**
 * The answer to a search or browse of data assets (GET /v1/data-assets): the
 * data assets of one page, the total and page numbers, and the facets that
 * give each filter its options and counts.
 */
export const dataAssetListDocument = Joi.object({
  data: Joi.array().items(dataAssetResource).max(maxListLength).required(),
  meta: Joi.object({
    total: Joi.number().integer().min(0).max(maxCount).required(),
    page: Joi.object({
      number: Joi.number().integer().min(1).max(maxCount).required(),
      totalPages: Joi.number().integer().min(0).max(maxCount).required()
    })
      .unknown(true)
      .required(),
    facets: Joi.object({
      dataAssetType: facetValues,
      domain: facetValues,
      category: facetValues,
      organisation: facetValues,
      deliveryGroup: facetValues
    }).unknown(true)
  })
    .unknown(true)
    .required()
}).unknown(true)

// The longest BCP 47 language tag worth reading; the page checks its shape
const maxLanguageTagLength = 35
const maxDateLength = 10

// Each type of included record, with the attributes the page writes into
// markup, bounded. A member the page doesn't read is let through
const includedAttributes = {
  people: {
    name: text(maxPersonNameLength).allow(null),
    emailAddressReference: text(maxEmailLength).allow(null)
  },
  organisations: { name },
  deliveryGroups: { name },
  informationAssets: { name, retentionPeriodDescription: description },
  keywords: { name, languageCode: text(maxLanguageTagLength).allow('') },
  distributions: {
    name,
    description,
    accessReference: address,
    downloadReference: address,
    brokerReference: address,
    topicName: name,
    versionNumber: name,
    byteSizeQuantity: Joi.number().integer().min(0)
  },
  dataServices: { titleName: name, endpointReference: address },
  dataAssetRelationships: {
    targetResourceIdentifier: address,
    description
  },
  dataAssetGovernanceAssignments: {
    effectiveFromDate: text(maxDateLength),
    effectiveToDate: text(maxDateLength).allow(null),
    withdrawnFlag: Joi.boolean()
  },
  dataAssetCustodians: {
    effectiveFromDate: text(maxDateLength),
    effectiveToDate: text(maxDateLength).allow(null),
    withdrawnFlag: Joi.boolean()
  },
  dataAssets: { titleName: name }
}

function includedSchema(type, attributes) {
  return resource.keys({
    type: Joi.string().valid(type).required(),
    attributes: Joi.object(attributes).unknown(true),
    meta: Joi.object({
      directoryStatus: Joi.string().valid('found', 'notFound', 'unavailable')
    }).unknown(true)
  })
}

// A record of any other type has only the general checks. Chained, because an
// array's item list would accept a record that fails its own type's schema
// by matching a looser one
const includedRecord = Object.entries(includedAttributes).reduceRight(
  (otherwise, [type, attributes]) =>
    Joi.alternatives().conditional(
      Joi.object({ type: Joi.valid(type) }).unknown(true),
      { then: includedSchema(type, attributes), otherwise }
    ),
  resource
)

// What a data asset's own page reads from it
const dataAssetDocumentAttributes = Joi.object({
  titleName: name.min(1).required(),
  description,
  accessRightsDescription: description,
  provenanceDescription: description,
  spatialCoverageDescription: description,
  versionNumber: name
}).unknown(true)

/**
 * One data asset with the records included with it (GET
 * /v1/data-assets/{identifier}). It checks what every page reads, and bounds
 * the text the page writes into markup; the page's view reads the rest,
 * leaving out what a record doesn't have.
 */
export const dataAssetDocument = Joi.object({
  data: dataAssetResource
    .keys({
      attributes: dataAssetDocumentAttributes.required(),
      meta: Joi.object({
        permissions: Joi.object({ canManage: Joi.boolean() }).unknown(true)
      }).unknown(true)
    })
    .required(),
  included: Joi.array().items(includedRecord).max(maxListLength)
}).unknown(true)

/**
 * A data asset the API has just changed (PATCH /v1/data-assets/{identifier}):
 * the changed data asset, and `meta.returnedToDraft`, which says whether the
 * change sent a published data asset back to Draft. It is always there, so a
 * response without it is one the UI can't use.
 */
export const dataAssetChangedDocument = dataAssetDocument.keys({
  meta: returnedToDraftMeta
})

// A publication check or recommendation: its code, the story's words (which
// can name a distribution) and the member that fixes it
const maxCheckDetailLength = 500
const publicationCheck = Joi.object({
  code: Joi.string().pattern(errorCodePattern).max(maxCodeLength).required(),
  detail: Joi.string().max(maxCheckDetailLength).required(),
  member: Joi.string().max(maxPointerLength).required()
}).unknown(true)

/**
 * A data asset's outstanding publication checks and its recommendations (GET
 * /v1/data-assets/{identifier}/publication-checks). Both can be empty.
 */
export const publicationChecksDocument = Joi.object({
  data: Joi.object({
    type: Joi.string().valid('publicationChecks').required(),
    id: dataAssetIdentifier.required(),
    attributes: Joi.object({
      outstandingChecks: Joi.array()
        .items(publicationCheck)
        .max(maxListLength)
        .required(),
      recommendations: Joi.array()
        .items(publicationCheck)
        .max(maxListLength)
        .required()
    })
      .unknown(true)
      .required()
  })
    .unknown(true)
    .required()
}).unknown(true)

/**
 * The errors of a failed response. An error whose code isn't made of capital
 * letters, numbers and underscores is refused, so a code is always safe to log.
 */
export const errorDocument = Joi.object({
  errors: Joi.array()
    .items(
      Joi.object({
        status: Joi.string().pattern(/^[45]\d{2}$/),
        code: Joi.string().pattern(errorCodePattern).max(maxCodeLength),
        source: Joi.object({
          pointer: Joi.string().max(maxPointerLength),
          parameter: Joi.string().max(maxCodeLength)
        }).unknown(true),
        meta: Joi.object({
          member: Joi.string().max(maxPointerLength),
          dataAssetIdentifiers: Joi.array()
            .items(Joi.string().pattern(dataAssetIdentifierPattern))
            .max(maxListLength),
          otherDataAssetCount: Joi.number().integer().min(0)
        }).unknown(true)
      }).unknown(true)
    )
    .min(1)
    .max(maxListLength)
    .required()
}).unknown(true)

/**
 * Checks a body against a schema, and says which members failed, never their
 * values, because values can hold personal data.
 * @param {import('joi').Schema} schema
 * @param {unknown} body
 * @returns {{ isValid: boolean, problems: string[] }}
 */
export function checkAgainst(schema, body) {
  const { error } = schema.validate(body, { abortEarly: false, convert: false })
  if (!error) {
    return { isValid: true, problems: [] }
  }

  return {
    isValid: false,
    problems: error.details
      .slice(0, maxProblems)
      .map(({ path, type }) => `${path.join('.') || 'body'}: ${type}`)
  }
}
