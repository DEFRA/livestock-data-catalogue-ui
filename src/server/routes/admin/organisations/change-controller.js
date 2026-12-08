import { dropRecordNames } from '#/server/common/helpers/catalogue-api/record-names.js'
import { organisationDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { createChangeRoutes } from '../change-record.js'
import {
  allowListsOf,
  loadOrganisationChoices,
  savedChoiceName
} from './organisation-choices.js'
import { changeDocument, readOrganisation } from './organisation-documents.js'
import {
  apiFieldsFor,
  organisationFields,
  organisationRules
} from './organisation-fields.js'
import { buildFormPage } from './organisation-form-page.js'
import {
  organisationsAddress,
  organisationsPath
} from './organisation-paths.js'

/**
 * One question page for each field of an organisation (UI-PAGES.md section
 * 6.2), built by the code that organisations and delivery groups share
 * (change-record.js).
 */

function needsOf(field) {
  return {
    types: field.id === 'organisationType',
    parents: field.id === 'parentOrganisation'
  }
}

/**
 * The GET and POST routes of every change page.
 */
export const changeOrganisationRoutes = createChangeRoutes({
  addressBase: organisationsAddress,
  paramName: 'organisationId',
  collection: 'organisations',
  schema: organisationDocument,
  fields: organisationFields,
  submitText: 'Save organisation',
  conflictTitle:
    'Someone else changed this organisation after you opened this page',
  changedMessage: (name) => `Organisation changed. Its name is ${name}`,
  dropCache: () => dropRecordNames(organisationsPath),
  readValues: readOrganisation,
  loadChoices: (client, field) =>
    loadOrganisationChoices(client, needsOf(field)),
  ruleFor: (field, choices) =>
    organisationRules(allowListsOf(choices))[field.id],
  buildFormPage: ({ field, values, formErrors, choices }) =>
    buildFormPage({
      fieldIds: [field.id],
      values,
      formErrors,
      choices,
      isPageHeading: true
    }),
  apiFieldsFor: (field, saved) =>
    apiFieldsFor([field.id], { organisation: saved.name }),
  savedLabel: savedChoiceName,
  changeDocument
})
