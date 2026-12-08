import Joi from 'joi'

import {
  indexIncluded,
  relatedId,
  relatedIds,
  relatedOne
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { listAll } from '#/server/common/helpers/catalogue-api/list-all.js'
import { getReferenceList } from '#/server/common/helpers/catalogue-api/reference-data.js'
import {
  recordNames,
  referenceNames
} from '#/server/common/helpers/data-assets/names.js'
import {
  dataServicesPath,
  deliveryGroupsPath,
  informationAssetsPath,
  organisationsPath
} from '#/server/common/helpers/forms/api-paths.js'
import {
  checkboxesFieldView,
  radiosFieldView
} from '#/server/common/helpers/forms/field-view.js'
import { choiceRule } from '#/server/common/helpers/forms/form-checks.js'
import { loadNamedRecords } from '#/server/common/helpers/forms/form-records.js'
import { describePerson } from '../../../data-assets/data-asset-people.js'
import { nameOfCode } from '../../sections/answer-rows.js'

/**
 * A question answered by choosing from what the page offers (UI-PAGES.md
 * section 5.5): radios for one answer, checkboxes for any number. The API
 * member is a relationship. The choices are a reference list (a code is its
 * ID), or the registered people (UD24: every one, however many pages).
 *
 * `loadChoices` reads what the page offers, as `{ value, text, hint? }`. Only
 * what the page offered is accepted back (an allow-list).
 */

const peoplePath = '/v1/people'
// The list of a question answered from the registered people. Every other list
// is a reference list of that name, and each is also the type of its records,
// except the paged lists that follow
export const peopleList = 'people'
// Organisations and delivery groups are paged lists of records that the API
// doesn't keep as reference lists. Every one is offered (UD24), read afresh
export const organisationsList = 'organisations'
export const deliveryGroupsList = 'deliveryGroups'
// The data services a distribution can be delivered by: a paged list of records
export const dataServicesList = 'dataServices'
// The information assets a data asset can be governed by: a paged list of records
export const informationAssetsList = 'informationAssets'
// The radio that means "no answer is an answer": a data asset with no delivery
// group. No ID or code is this, so it can't be mistaken for a choice
export const noneValue = 'none'
const noneDivider = 'or'
const maxChoices = 1000
const maxCodeLength = 64
const listSeparator = ', '

const isMany = (field) => field.type === 'checkboxes'

function withHint(choice, hint) {
  return typeof hint === 'string' && hint !== '' ? { ...choice, hint } : choice
}

function listChoice({ id, name, description }) {
  return withHint({ value: id, text: name }, description)
}

/** A format says what its media type is (UI-PAGES.md section 5.7) */
function formatChoice({ id, name, mediaType }) {
  return withHint({ value: id, text: name }, mediaType)
}

const notApplicableCode = 'NOT_APPLICABLE'
const notApplicableHint = 'Use this only where normal licensing does not apply'

/** A licence says its version, and "Not applicable" says when to use it */
function licenceChoice({ id, name, versionNumber }) {
  const text = [name, versionNumber]
    .filter((part) => typeof part === 'string' && part !== '')
    .join(' ')

  return withHint(
    { value: id, text },
    id === notApplicableCode ? notApplicableHint : undefined
  )
}

/**
 * A relationship type's description only repeats its name ("Derived from the
 * target"), so it is the name alone (UI-PAGES.md section 5.9).
 */
function nameOnlyChoice({ id, name }) {
  return { value: id, text: name }
}

// How a reference list's values are drawn when it isn't a name with its
// description as the hint
const listChoices = new Map([
  ['distributionFormats', formatChoice],
  ['licences', licenceChoice],
  ['relationshipTypes', nameOnlyChoice]
])

/** The organisation and email address that tell people with one name apart */
function personHint(person, included) {
  const organisation = relatedOne(person, 'organisation', included)?.name
  const email = person.attributes?.emailAddressReference
  return [organisation, email]
    .filter((part) => typeof part === 'string' && part !== '')
    .join(listSeparator)
}

async function loadPeople(client) {
  const { data, included } = await listAll(client, peoplePath, {
    query: { include: 'organisation' }
  })
  const index = indexIncluded({ included })

  return data
    .map((person) => ({
      value: person.id,
      text: describePerson(person),
      hint: personHint(person, index)
    }))
    .sort((first, second) => first.text.localeCompare(second.text))
}

function byName(first, second) {
  return first.text.localeCompare(second.text)
}

async function loadOrganisations(client) {
  const organisations = await loadNamedRecords(client, organisationsPath)

  return organisations
    .map(({ id, name }) => ({ value: id, text: name }))
    .sort(byName)
}

/** Every delivery group, with its organisation as the hint, as tested */
async function loadDeliveryGroups(client) {
  const [{ data }, organisationNames] = await Promise.all([
    listAll(client, deliveryGroupsPath),
    recordNames(client, organisationsPath)
  ])

  return data
    .filter(({ attributes }) => typeof attributes?.name === 'string')
    .map((group) => ({
      value: group.id,
      text: group.attributes.name,
      hint: organisationNames.get(relatedId(group, 'organisation')) ?? ''
    }))
    .sort(byName)
}

/** Every data service, with its endpoint address as the hint, as tested */
async function loadDataServices(client) {
  const { data } = await listAll(client, dataServicesPath)

  return data
    .filter(({ attributes }) => typeof attributes?.titleName === 'string')
    .map(({ id, attributes }) =>
      withHint(
        { value: id, text: attributes.titleName },
        attributes.endpointReference
      )
    )
    .sort(byName)
}

/**
 * Every information asset, with its security classification and retention
 * period as the hint (UI-PAGES.md section 5.8): they are what choosing one
 * gives the data asset.
 */
async function loadInformationAssets(client) {
  const [{ data }, classifications] = await Promise.all([
    listAll(client, informationAssetsPath),
    referenceNames(client, 'securityClassifications')
  ])

  return data
    .filter(({ attributes }) => typeof attributes?.name === 'string')
    .map((record) => {
      const retention = record.attributes.retentionPeriodDescription
      const classification = nameOfCode(
        classifications,
        relatedId(record, 'securityClassification')
      )

      return withHint(
        { value: record.id, text: record.attributes.name },
        [classification, retention && `kept for ${retention}`]
          .filter(Boolean)
          .join(listSeparator)
      )
    })
    .sort(byName)
}

const pagedLists = new Map([
  [peopleList, loadPeople],
  [organisationsList, loadOrganisations],
  [deliveryGroupsList, loadDeliveryGroups],
  [dataServicesList, loadDataServices],
  [informationAssetsList, loadInformationAssets]
])

/**
 * What the page offers for a field.
 * @param {object} client
 * @param {object} field
 * @returns {Promise<{ value: string, text: string, hint?: string }[]>}
 */
export async function loadChoices(client, field) {
  const loadPaged = pagedLists.get(field.list)
  if (loadPaged) {
    return loadPaged(client)
  }

  const toChoice = listChoices.get(field.list) ?? listChoice
  return (await getReferenceList(client, field.list)).map(toChoice)
}

function chosenOf(field, values) {
  const answer = values[field.id]
  const list = Array.isArray(answer) ? answer : [answer]
  return list.filter((item) => typeof item === 'string' && item !== '')
}

function manyRule(field, choices) {
  const offered = new Set(choices.map(({ value }) => value))
  const message = field.messages.REQUIRED

  return Joi.array()
    .items(Joi.string())
    .required()
    .custom((value, helpers) =>
      value.length > 0 && value.every((item) => offered.has(item))
        ? value
        : helpers.error('choice.notOffered')
    )
    .messages({
      'any.required': message,
      'array.base': message,
      'choice.notOffered': message
    })
}

function nameOf(choices, value) {
  return choices.find((choice) => choice.value === value)?.text ?? value
}

/**
 * The classes that make a long word break at the edge of a narrow screen
 * (WCAG 1.4.10): an email address or a name can be one long word. A label
 * breaks it with the GOV.UK Frontend utility. A hint can't, because it is a
 * flex item that stays as wide as its longest word, so it has a class of the
 * service's own (see components/_break-anywhere.scss).
 */
const breakLongWords = 'govuk-!-text-break-word'
const breakAnywhere = 'app-break-anywhere'

function itemsOf(choices, chosen) {
  return choices.map(({ value, text, hint }) => ({
    value,
    text,
    label: { classes: breakLongWords },
    ...(hint ? { hint: { text: hint, classes: breakAnywhere } } : {}),
    checked: chosen.includes(value)
  }))
}

/**
 * The choices that follow an "or" divider (the GOV.UK Radios guidance): a
 * choice the list itself has that is the opposite of the others (`NONE` for
 * authentication), then "None", which is no answer at all (a data asset with no
 * delivery group), then any other way out the page gives (`otherChoices`, such
 * as adding a data service).
 */
function afterDivider(field, items, chosen) {
  const named = items.filter(({ value }) => value === field.dividedCode)
  const none = field.noneText
    ? [
        {
          value: noneValue,
          text: field.noneText,
          checked: chosen.includes(noneValue)
        }
      ]
    : []
  const others = (field.otherChoices ?? []).map(({ value, text }) => ({
    value,
    text,
    checked: chosen.includes(value)
  }))

  return [...named, ...none, ...others]
}

function arranged(field, items, chosen) {
  const after = afterDivider(field, items, chosen)
  if (after.length === 0) {
    return items
  }

  // With nothing listed there is nothing to be "or" from
  const before = items.filter(({ value }) => value !== field.dividedCode)
  return before.length === 0
    ? after
    : [...before, { divider: noneDivider }, ...after]
}

/** The values a radio can have besides the list's own: none, and the others */
function extraValues(field) {
  return [
    ...(field.noneText ? [noneValue] : []),
    ...(field.otherChoices ?? []).map(({ value }) => value)
  ]
}

function linkage(field, id) {
  return { type: field.list, id }
}

/** What the API is sent for a choice of one: "None" removes the answer */
function linkOf(field, value) {
  return value === noneValue ? null : linkage(field, value)
}

export const choiceField = {
  formRule: (field) => ({
    [field.id]: isMany(field)
      ? Joi.array()
          .items(Joi.string().max(maxCodeLength))
          .single()
          .max(maxChoices)
      : Joi.string().allow('')
  }),

  values: (field, { data }) => ({
    [field.id]: isMany(field)
      ? relatedIds(data, field.member)
      : (relatedId(data, field.member) ?? '')
  }),

  read: (field, values) =>
    isMany(field) ? chosenOf(field, values) : (values[field.id] ?? ''),

  rule: (field, choices) =>
    isMany(field)
      ? manyRule(field, choices)
      : choiceRule(
          [...choices.map(({ value }) => value), ...extraValues(field)],
          field.messages.REQUIRED
        ),

  document: (field, value) => ({
    relationships: {
      [field.member]: {
        data: isMany(field)
          ? [...new Set(value)].map((id) => linkage(field, id))
          : linkOf(field, value)
      }
    }
  }),

  view(field, { values, fieldErrors, isPageHeading, choices }) {
    const context = { fieldErrors, isPageHeading }
    const chosen = chosenOf(field, values)
    const items = itemsOf(choices, chosen)

    return isMany(field)
      ? checkboxesFieldView(field, items, context)
      : radiosFieldView(field, arranged(field, items, chosen), context)
  },

  // "None" is the same as no answer saved, so it's not a change to name
  canonical: (field, values) =>
    chosenOf(field, values)
      .filter((value) => value !== noneValue)
      .toSorted((first, second) => first.localeCompare(second))
      .join(listSeparator),

  describe: (field, { values, choices }) => ({
    label:
      chosenOf(field, values)
        .map((value) => nameOf(choices, value))
        .join(listSeparator) || undefined
  }),

  pointers: (field) => [
    `/data/relationships/${field.member}`,
    `/data/relationships/${field.member}/data`
  ]
}
