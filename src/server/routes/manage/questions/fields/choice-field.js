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
  checkboxesFieldView,
  radiosFieldView
} from '#/server/common/helpers/forms/field-view.js'
import { choiceRule } from '#/server/common/helpers/forms/form-checks.js'
import { describePerson } from '../../../data-assets/data-asset-people.js'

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
// is a reference list of that name, and each is also the type of its records
export const peopleList = 'people'
const maxChoices = 1000
const maxCodeLength = 64
const listSeparator = ', '

const isMany = (field) => field.type === 'checkboxes'

function listChoice({ id, name, description }) {
  return {
    value: id,
    text: name,
    ...(typeof description === 'string' && description !== ''
      ? { hint: description }
      : {})
  }
}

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

/**
 * What the page offers for a field.
 * @param {object} client
 * @param {object} field
 * @returns {Promise<{ value: string, text: string, hint?: string }[]>}
 */
export async function loadChoices(client, field) {
  if (field.list === peopleList) {
    return loadPeople(client)
  }

  return (await getReferenceList(client, field.list)).map(listChoice)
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

function itemsOf(choices, chosen) {
  return choices.map(({ value, text, hint }) => ({
    value,
    text,
    ...(hint ? { hint: { text: hint } } : {}),
    checked: chosen.includes(value)
  }))
}

function linkage(field, id) {
  return { type: field.list, id }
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
          choices.map(({ value }) => value),
          field.messages.REQUIRED
        ),

  document: (field, value) => ({
    relationships: {
      [field.member]: {
        data: isMany(field)
          ? [...new Set(value)].map((id) => linkage(field, id))
          : linkage(field, value)
      }
    }
  }),

  view(field, { values, fieldErrors, isPageHeading, choices }) {
    const context = { fieldErrors, isPageHeading }
    const items = itemsOf(choices, chosenOf(field, values))

    return isMany(field)
      ? checkboxesFieldView(field, items, context)
      : radiosFieldView(field, items, context)
  },

  canonical: (field, values) =>
    chosenOf(field, values)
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
