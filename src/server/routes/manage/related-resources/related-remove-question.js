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

const removeMessage = 'Select yes if you want to remove it'
const genericName = 'this related resource'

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
