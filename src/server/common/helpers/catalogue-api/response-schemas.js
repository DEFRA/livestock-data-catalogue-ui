import Joi from 'joi'

import { dataAssetIdentifierPattern } from './path-patterns.js'

/**
 * Joi checks on the parts of each API response the UI uses (UD5). A schema
 * checks only what the UI reads and lets other members through, so the backend
 * can add members without breaking the UI, and refuses anything the UI would
 * otherwise have to guess at.
 */

const maxCodeLength = 64
const maxListLength = 1000
// A name is at most 200 characters (the data model's rule for names)
const maxNameLength = 200
// A JSON pointer or a meta member in an error
const maxPointerLength = 1000
const maxRoles = 10
// A failed check names this many members at most, so a large bad answer can't
// fill the log
const maxProblems = 10
const errorCodePattern = /^[A-Z][A-Z0-9_]*$/
// Looser than a path's reference code: it also reads a role such as DataSteward
const looseCodePattern = /^[A-Za-z0-9_-]{1,64}$/
const resourceTypePattern = /^[A-Za-z]{1,64}$/

const uuid = Joi.string().guid()
const resourceType = Joi.string().pattern(resourceTypePattern)

// A resource the UI reads: its type and ID, and members it may use
const resource = Joi.object({
  type: resourceType.required(),
  id: Joi.string().min(1).max(maxCodeLength).required(),
  attributes: Joi.object().unknown(true),
  relationships: Joi.object().unknown(true),
  meta: Joi.object().unknown(true),
  links: Joi.object().unknown(true)
}).unknown(true)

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
// Facet and page counts are whole numbers; a total past this is a mistake
const maxCount = 100000000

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

// Longest values the contract gives for what the data asset page shows: names
// and titles 200, descriptions 2,000, addresses 2,048 characters. The contract
// gives no limit for a person's name or email address, which Microsoft Entra
// ID gives (a display name is at most 256 characters, an email address 320)
const maxDescriptionText = 2000
const maxAddressLength = 2048
const maxPersonNameLength = 256
const maxEmailLength = 320
// The longest BCP 47 language tag worth reading; the page checks its shape
const maxLanguageTagLength = 35
const maxDateLength = 10

const text = (max) => Joi.string().max(max)
const name = text(maxNameLength)
const description = text(maxDescriptionText)
const address = text(maxAddressLength)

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
  meta: Joi.object({ returnedToDraft: Joi.boolean().required() })
    .unknown(true)
    .required()
})

/**
 * An assignment or a custodian the API has just added or changed (POST and
 * PATCH on a data asset's governance assignments and custodians, and its Data
 * Owner changes): the record, and `meta.returnedToDraft`, which says whether the
 * change sent a published data asset back to Draft. It is always there, so a
 * response without it is one the UI can't use.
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
  meta: Joi.object({ returnedToDraft: Joi.boolean().required() })
    .unknown(true)
    .required()
}).unknown(true)

const returnedToDraftMeta = Joi.object({
  returnedToDraft: Joi.boolean().required()
})
  .unknown(true)
  .required()

/**
 * A distribution the API has just added or changed (POST and PATCH on a data
 * asset's distributions): the distribution, and `meta.returnedToDraft`, which
 * says whether the change sent a published data asset back to Draft. It is
 * always there, so a response without it is one the UI can't use.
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
 * The answer to removing something from inside a data asset (DELETE on a
 * distribution): 200, not 204, with only `meta.returnedToDraft`.
 */
export const removedFromDataAssetDocument = Joi.object({
  meta: returnedToDraftMeta
}).unknown(true)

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

// What the administration pages read from an organisation (UI-PAGES.md section
// 6.2). The lengths are the contract's: names 200, descriptions 2,000 and
// addresses 2,048 characters
const organisationAttributes = Joi.object({
  name: name.min(1).required(),
  abbreviatedName: name,
  description,
  websiteReference: address
}).unknown(true)

const optionalLinkage = (type, id) =>
  Joi.object({
    data: Joi.object({ type: Joi.string().valid(type).required(), id })
      .unknown(true)
      .allow(null)
      .required()
  }).unknown(true)

const organisationResource = resource.keys({
  type: Joi.string().valid('organisations').required(),
  id: uuid.required(),
  attributes: organisationAttributes.required(),
  relationships: Joi.object({
    parentOrganisation: optionalLinkage('organisations', uuid.required()),
    organisationType: optionalLinkage(
      'organisationTypes',
      Joi.string().pattern(looseCodePattern).required()
    ).required()
  })
    .unknown(true)
    .required()
})

// The 10-an-item page counts the administration lists show
const pageMeta = Joi.object({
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

/**
 * One organisation (GET, POST and PATCH /v1/organisations).
 */
export const organisationDocument = Joi.object({
  data: organisationResource.required()
}).unknown(true)

/**
 * One page of organisations (GET /v1/organisations).
 */
export const organisationListDocument = Joi.object({
  data: Joi.array().items(organisationResource).max(maxListLength).required(),
  meta: pageMeta
}).unknown(true)

// What the administration pages read from a delivery group (UI-PAGES.md
// section 6.3): its name and description, and the one organisation it is in
const deliveryGroupResource = resource.keys({
  type: Joi.string().valid('deliveryGroups').required(),
  id: uuid.required(),
  attributes: Joi.object({ name: name.min(1).required(), description })
    .unknown(true)
    .required(),
  relationships: Joi.object({
    organisation: Joi.object({
      data: Joi.object({
        type: Joi.string().valid('organisations').required(),
        id: uuid.required()
      })
        .unknown(true)
        .required()
    })
      .unknown(true)
      .required()
  })
    .unknown(true)
    .required()
})

/**
 * One delivery group (GET, POST and PATCH /v1/delivery-groups).
 */
export const deliveryGroupDocument = Joi.object({
  data: deliveryGroupResource.required()
}).unknown(true)

/**
 * One page of delivery groups (GET /v1/delivery-groups).
 */
export const deliveryGroupListDocument = Joi.object({
  data: Joi.array().items(deliveryGroupResource).max(maxListLength).required(),
  meta: pageMeta
}).unknown(true)

const directoryStatus = Joi.string().valid('found', 'notFound', 'unavailable')

// A person's name and email address are Microsoft Entra ID's, so they are
// bounded by Entra ID's own limits, and left out when it can't give them
const personResource = resource.keys({
  type: Joi.string().valid('people').required(),
  id: uuid.required(),
  attributes: Joi.object({
    name: text(maxPersonNameLength).allow(null),
    emailAddressReference: text(maxEmailLength).allow(null)
  })
    .unknown(true)
    .required(),
  meta: Joi.object({ directoryStatus: directoryStatus.required() })
    .unknown(true)
    .required()
})

/**
 * One page of registered people, with their organisations (GET /v1/people with
 * include=organisation).
 */
export const personListDocument = Joi.object({
  data: Joi.array().items(personResource).max(maxListLength).required(),
  included: Joi.array()
    .items(
      organisationResource.keys({
        relationships: Joi.object().unknown(true)
      })
    )
    .max(maxListLength),
  meta: pageMeta
}).unknown(true)

/**
 * A person who has just been registered (POST /v1/people).
 */
export const personDocument = Joi.object({
  data: personResource.required()
}).unknown(true)

// The API returns at most 25 users from Microsoft Entra ID
const maxDirectoryUsers = 25

/**
 * The users found in Microsoft Entra ID (POST /v1/directory-users/searches):
 * each has an Object ID, a name and, when Entra ID has one, an email address.
 */
export const directoryUserListDocument = Joi.object({
  data: Joi.array()
    .items(
      resource.keys({
        type: Joi.string().valid('directoryUsers').required(),
        id: uuid.required(),
        attributes: Joi.object({
          name: text(maxPersonNameLength).min(1).required(),
          emailAddressReference: text(maxEmailLength)
        })
          .unknown(true)
          .required()
      })
    )
    .max(maxDirectoryUsers)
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
