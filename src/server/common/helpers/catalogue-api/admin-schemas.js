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

export const organisationDocument = Joi.object({
  data: organisationResource.required()
}).unknown(true)

export const organisationListDocument = Joi.object({
  data: Joi.array().items(organisationResource).max(maxListLength).required(),
  meta: pageMeta
}).unknown(true)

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

export const deliveryGroupDocument = Joi.object({
  data: deliveryGroupResource.required()
}).unknown(true)

export const deliveryGroupListDocument = Joi.object({
  data: Joi.array().items(deliveryGroupResource).max(maxListLength).required(),
  meta: pageMeta
}).unknown(true)

const directoryStatus = Joi.string().valid('found', 'notFound', 'unavailable')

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

export const personDocument = Joi.object({
  data: personResource.required()
}).unknown(true)

const maxDirectoryUsers = 25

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
