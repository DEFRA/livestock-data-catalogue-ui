import Joi from 'joi'

import { keywordDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { escapeHtml } from '#/server/common/helpers/escape-html.js'
import { textFieldView } from '#/server/common/helpers/forms/field-view.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'
import { keywordItems } from '../../../data-assets/data-asset-sections.js'
import { relatedResources } from '#/server/common/helpers/catalogue-api/json-api.js'

const keywordsPath = '/v1/keywords'
export const maxKeywords = 30
export const maxKeywordLength = 200
export const batchSize = 5
const maxAnswerLength = maxKeywords * (maxKeywordLength + '\r\n'.length)
const lineBreaks = /\r\n?|\n/
const listSeparator = ', '

export function keywordsIn(answer) {
  const seen = new Set()

  return answer
    .split(lineBreaks)
    .map((line) => line.trim())
    .filter((name) => {
      const key = name.toLowerCase()
      const isNew = name !== '' && !seen.has(key)
      seen.add(key)
      return isNew
    })
}

function problemWith(answer) {
  if (answer.length > maxAnswerLength) {
    return 'tooMuch'
  }

  const names = keywordsIn(answer)
  if (names.length === 0) {
    return 'none'
  }
  if (names.some((name) => name.length > maxKeywordLength)) {
    return 'tooLong'
  }
  return names.length > maxKeywords ? 'tooMany' : null
}

function inBatches(names) {
  return Array.from(
    { length: Math.ceil(names.length / batchSize) },
    (_, index) => names.slice(index * batchSize, (index + 1) * batchSize)
  )
}

function findOrAdd(client, names) {
  return Promise.all(
    names.map((name) =>
      client.post(keywordsPath, {
        body: { data: { type: 'keywords', attributes: { name } } },
        schema: keywordDocument
      })
    )
  )
}

function namesOf(data, included) {
  return keywordItems({ data, included })
}

function htmlOf(items) {
  return items
    .map(({ text, lang }) =>
      lang
        ? `<span lang="${escapeHtml(lang)}">${escapeHtml(text)}</span>`
        : escapeHtml(text)
    )
    .join(listSeparator)
}

export const keywordsField = {
  formRule: (field) => ({ [field.id]: formField }),

  values: (field, { data, included }) => ({
    [field.id]: namesOf(data, included)
      .map(({ text }) => text)
      .join('\n')
  }),

  read: (field, values) => values[field.id] ?? '',

  rule: (field) =>
    Joi.any()
      .custom((answer, helpers) => {
        const problem = problemWith(answer)
        return problem
          ? helpers.message(field.messages[problem])
          : keywordsIn(answer)
      })
      .required(),

  async prepare(_field, names, { client, data, included }) {
    const idByName = new Map(
      relatedResources(data, 'keywords', included)
        .filter(({ attributes }) => typeof attributes?.name === 'string')
        .map(({ id, attributes }) => [attributes.name.toLowerCase(), id])
    )
    const added = names.filter((name) => !idByName.has(name.toLowerCase()))

    await inBatches(added).reduce(async (previous, batch) => {
      await previous
      const answers = await findOrAdd(client, batch)
      batch.forEach((name, index) =>
        idByName.set(name.toLowerCase(), answers[index].body.data.id)
      )
    }, Promise.resolve())

    return [...new Set(names.map((name) => idByName.get(name.toLowerCase())))]
  },

  document: (field, ids) => ({
    relationships: {
      [field.member]: {
        data: ids.map((id) => ({ type: 'keywords', id }))
      }
    }
  }),

  view: (field, context) =>
    textFieldView({ control: 'textarea', ...field }, context),

  canonical: (field, values) =>
    keywordsIn(values[field.id] ?? '')
      .map((name) => name.toLowerCase())
      .toSorted((first, second) => first.localeCompare(second))
      .join('\n'),

  describe(_field, { data, included }) {
    const items = namesOf(data, included)
    return {
      label: items.map(({ text }) => text).join(listSeparator) || undefined,
      html: htmlOf(items)
    }
  },

  pointers: (field) => [
    `/data/relationships/${field.member}`,
    `/data/relationships/${field.member}/data`,
    '/data/attributes/name'
  ]
}
