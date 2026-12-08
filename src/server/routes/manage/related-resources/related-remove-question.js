import { dataAssetItemPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { removedFromDataAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { defineQuestion } from '../questions/definitions/question-helpers.js'
import { yes } from '../questions/fields/yes-no-field.js'
import { findRelationship, targetOf } from './related-target.js'
import {
  relationshipsInclude,
  relationshipsMember,
  removePage,
  removeParameter,
  section
} from './related-words.js'

/**
 * Removing a related resource (UI-PAGES.md section 5.9, S16), after the user
 * confirms it, whatever it is related to, including a data asset they can't
 * see. "No" leaves everything as it is. The API answers with 200 and
 * `meta.returnedToDraft`, which is never true because a relationship is not a
 * material change, but the page leaves the "draft again" notice if it is.
 */

const removeMessage = 'Select yes if you want to remove it'
const genericName = 'this related resource'

/** The confirmation, in words that name what is removed */
function removeWords(name) {
  const heading = `Are you sure you want to remove ${name} from the related resources?`

  return {
    heading,
    fields: [
      {
        type: 'yesNo',
        member: 'confirm',
        changes: relationshipsMember,
        question: heading,
        // The question names the related resource, which can be an address
        // with no break in it
        hasUserText: true,
        messages: { REQUIRED: removeMessage }
      }
    ]
  }
}

const generic = removeWords(genericName)

export const removeQuestion = defineQuestion({
  path: removePage,
  section,
  include: relationshipsInclude,
  heading: generic.heading,
  fields: generic.fields,
  submitText: 'Remove related resource',
  savedAction: 'related-resource-removed',
  hasSavedAnswers: false,
  isSaveNeeded: ({ confirm }) => confirm === yes,
  resolve(details) {
    const relationship = findRelationship(details)
    const id = details.params[removeParameter]

    return {
      ...removeWords(targetOf(relationship, details.included).label),
      save: (identifier) => ({
        method: 'delete',
        path: dataAssetItemPath(identifier, 'data-asset-relationships', id),
        type: 'dataAssetRelationships',
        id,
        schema: removedFromDataAssetDocument
      })
    }
  }
})
