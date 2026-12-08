import Joi from 'joi'

import {
  address,
  description,
  looseCodePattern,
  maxCount,
  maxEmailLength,
  maxListLength,
  maxPersonNameLength,
  name,
  resource,
  text,
  uuid
} from './schema-parts.js'

/**
 * What the administration pages read (UI-PAGES.md section 6): organisations,
 * delivery groups, registered people and the users found in Microsoft Entra ID.
 * The lengths are the contract's: names 200, descriptions 2,000 and addresses
 * 2,048 characters.
 */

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

// A delivery group's name and description, and the one organisation it is in
// (UI-PAGES.md section 6.3)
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
