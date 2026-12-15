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

export {
  dataAssetActionDocument,
  dataServiceDocument,
  distributionChangedDocument,
  governanceChangedDocument,
  informationAssetDocument,
  keywordDocument,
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
const maxProblems = 10

const nextLink = Joi.string().max(2048).allow(null)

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

export const listDocument = Joi.object({
  data: Joi.array().items(resource).max(maxListLength).required(),
  included: Joi.array().items(resource).max(maxListLength),
  links: Joi.object({ next: nextLink }).unknown(true),
  meta: Joi.object().unknown(true)
}).unknown(true)

const referenceValueResource = resource.keys({
  id: Joi.string().pattern(looseCodePattern).required(),
  attributes: Joi.object({
    name: Joi.string().min(1).max(maxNameLength).required()
  })
    .unknown(true)
    .required()
})

export const referenceListDocument = Joi.object({
  data: Joi.array().items(referenceValueResource).max(maxListLength).required()
}).unknown(true)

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

const maxLanguageTagLength = 35
const maxDateLength = 10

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

const includedRecord = Object.entries(includedAttributes).reduceRight(
  (otherwise, [type, attributes]) =>
    Joi.alternatives().conditional(
      Joi.object({ type: Joi.valid(type) }).unknown(true),
      { then: includedSchema(type, attributes), otherwise }
    ),
  resource
)

const dataAssetDocumentAttributes = Joi.object({
  titleName: name.min(1).required(),
  description,
  accessRightsDescription: description,
  provenanceDescription: description,
  spatialCoverageDescription: description,
  versionNumber: name
}).unknown(true)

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

export const dataAssetChangedDocument = dataAssetDocument.keys({
  meta: returnedToDraftMeta
})

const maxCheckDetailLength = 500
const publicationCheck = Joi.object({
  code: Joi.string().pattern(errorCodePattern).max(maxCodeLength).required(),
  detail: Joi.string().max(maxCheckDetailLength).required(),
  member: Joi.string().max(maxPointerLength).required()
}).unknown(true)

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
