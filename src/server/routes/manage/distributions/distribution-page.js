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

export function changeOf(id) {
  return (identifier) => ({
    method: 'patch',
    path: dataAssetItemPath(identifier, section, id),
    type: 'distributions',
    id,
    schema: distributionChangedDocument
  })
}

export function ofDistribution(field) {
  return { ...field, changes: distributionsMember }
}

export function distributionPage({
  slug,
  heading,
  field,
  fields = [{ ...field, question: heading }],
  resolveMore = () => ({}),
  hasSteps = true,
  ...page
}) {
  return defineQuestion({
    section,
    include: distributionsInclude,
    savedAction: 'distribution-changed',
    steps: hasSteps ? stepsFor(slug) : undefined,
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
        caption: `${details.data.attributes.titleName}: ${name}`,
        save: changeOf(id),
        ...more,
        ...(more.fields ? { fields: more.fields.map(ofDistribution) } : {})
      }
    }
  })
}
