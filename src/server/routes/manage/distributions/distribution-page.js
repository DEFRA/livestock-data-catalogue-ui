import { dataAssetItemPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { distributionChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { defineQuestion } from '../questions/definitions/question-helpers.js'
import { findDistribution, nameOf } from './distribution-items.js'
import { stepsFor } from './distribution-steps.js'
import {
  addressOf,
  distributionsInclude,
  distributionsMember,
  pageOf,
  section
} from './distribution-words.js'

/**
 * What the pages about one distribution have in common (UI-PAGES.md section
 * 5.7, ADR 8 to 10). Each is about the distribution its address names by its
 * ID, so the page is made for it when it is opened: its answers are the
 * distribution's, its address has the ID, its caption names it, and it doesn't
 * exist when the distribution isn't in the data asset. It saves with `PATCH`
 * on the distribution, with the data asset's revision.
 */

/**
 * The change to send for one distribution: its own ID, and nothing but what
 * the page asks.
 * @param {string} id - the distribution's ID, which the address checked
 * @returns {(identifier: string) => import('../questions/question-answers.js').SaveTarget}
 */
export function changeOf(id) {
  return (identifier) => ({
    method: 'patch',
    path: dataAssetItemPath(identifier, section, id),
    type: 'distributions',
    id,
    schema: distributionChangedDocument
  })
}

/**
 * Every member of a distribution is material, so a field says it changes the
 * data asset's `distributions` (UD15).
 * @param {object} field
 */
export function ofDistribution(field) {
  return { ...field, changes: distributionsMember }
}

/**
 * @param {object} options
 * @param {string} options.slug - the page's last part, such as `type`
 * @param {string} options.heading - the question, and the page's title
 * @param {object[]} [options.fields] - what the page asks
 * @param {object} [options.field] - the one question of a page that asks one,
 * which is the heading
 * @param {(details: { distribution: object, name: string }) => object} [options.resolveMore]
 * - what else is for this distribution, such as its fields and its words
 * @param {object} [options.page] - anything else the page says
 */
export function distributionPage({
  slug,
  heading,
  field,
  fields = [{ ...field, question: heading }],
  resolveMore = () => ({}),
  ...page
}) {
  return defineQuestion({
    section,
    include: distributionsInclude,
    savedAction: 'distribution-changed',
    steps: stepsFor(slug),
    path: pageOf(slug),
    heading,
    fields: fields.map(ofDistribution),
    ...page,
    resolve(details) {
      const distribution = findDistribution(details)
      const id = details.params.distributionId
      const name = nameOf(distribution)
      const more = resolveMore({ distribution, name, id })

      return {
        path: addressOf(id, slug),
        record: distribution,
        // So the user can tell which distribution this is
        caption: `${details.data.attributes.titleName}: ${name}`,
        save: changeOf(id),
        ...more,
        ...(more.fields ? { fields: more.fields.map(ofDistribution) } : {})
      }
    }
  })
}
