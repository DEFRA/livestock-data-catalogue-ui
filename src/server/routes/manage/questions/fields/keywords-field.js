import Joi from 'joi'

import { keywordDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { escapeHtml } from '#/server/common/helpers/escape-html.js'
import { textFieldView } from '#/server/common/helpers/forms/field-view.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'
import { keywordItems } from '../../../data-assets/data-asset-sections.js'
import { relatedResources } from '#/server/common/helpers/catalogue-api/json-api.js'

/**
 * The keywords, one on each line (UI-PAGES.md section 5.5, S14). A keyword the
 * data asset already has keeps its ID. Each new one is found or added with
 * `POST /v1/keywords` (in English, which is the API's default), a few at a
 * time, then the list of IDs, each once, is saved with the data asset. Blank
 * lines are ignored, and a repeat that differs only in case is saved once
 * (Q19). A keyword stays in the shared list even if the save that follows
 * fails.
 */

const keywordsPath = '/v1/keywords'
export const maxKeywords = 30
export const maxKeywordLength = 200
// A new keyword is a call to the API, which limits them for each user (120 a
// minute), so a save asks for a few at a time
export const batchSize = 5
// 30 keywords of 200 characters, each on a line ended by `\r\n`: an answer
// longer than this is refused before it is split into lines
const maxAnswerLength = maxKeywords * (maxKeywordLength + '\r\n'.length)
const lineBreaks = /\r\n?|\n/
const listSeparator = ', '

/**
 * The keywords typed: one for each line, trimmed, with blank lines left out
 * and a repeat (ignoring case) left out.
 * @param {string} answer
 * @returns {string[]}
 */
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

/** Finds or adds each keyword of a batch, at the same time */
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

// The items come from `keywordItems`, which gives a `lang` only for a tag of
// the BCP 47 shape (the data asset page's pattern) other than the page's own,
// so nothing else is ever written into the attribute. It is escaped as well.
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

  /**
   * Gives the IDs of the keywords, in the order of the lines. A keyword the
   * data asset already has (by name, ignoring case) keeps its ID and is not
   * sent. Each new one is found or added with `POST /v1/keywords`, a few at a
   * time, so one save never asks for more than a small batch at once.
   */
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

    // Two names can be one keyword in the list, so each ID is saved once
    return [...new Set(names.map((name) => idByName.get(name.toLowerCase())))]
  },

  document: (field, ids) => ({
    relationships: {
      [field.member]: {
        data: ids.map((id) => ({ type: 'keywords', id }))
      }
    }
  }),

  // Typed on lines, so a textarea
  view: (field, context) =>
    textFieldView({ control: 'textarea', ...field }, context),

  canonical: (field, values) =>
    keywordsIn(values[field.id] ?? '')
      .map((name) => name.toLowerCase())
      .toSorted((first, second) => first.localeCompare(second))
      .join('\n'),

  /** The saved keywords, with those in another language marked (WCAG 3.1.2) */
  describe(_field, { data, included }) {
    const items = namesOf(data, included)
    return {
      label: items.map(({ text }) => text).join(listSeparator) || undefined,
      html: htmlOf(items)
    }
  },

  // The relationship, and the name of a keyword the API refused when it was
  // found or added (`/data/attributes/name` of POST /v1/keywords), so the
  // message is on the field
  pointers: (field) => [
    `/data/relationships/${field.member}`,
    `/data/relationships/${field.member}/data`,
    '/data/attributes/name'
  ]
}
