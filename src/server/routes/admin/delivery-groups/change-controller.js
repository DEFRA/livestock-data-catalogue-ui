import { dropRecordNames } from '#/server/common/helpers/catalogue-api/record-names.js'
import { deliveryGroupDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { createChangeRoutes } from '../change-record.js'
import {
  changeDocument,
  readDeliveryGroup
} from './delivery-group-documents.js'
import {
  apiFieldsFor,
  changeableFields,
  deliveryGroupRules
} from './delivery-group-fields.js'
import { buildFormPage } from './delivery-group-form-view.js'
import {
  deliveryGroupsAddress,
  deliveryGroupsPath
} from './delivery-group-paths.js'

export const changeDeliveryGroupRoutes = createChangeRoutes({
  addressBase: deliveryGroupsAddress,
  paramName: 'deliveryGroupId',
  collection: 'delivery-groups',
  schema: deliveryGroupDocument,
  fields: changeableFields,
  submitText: 'Save delivery group',
  conflictTitle:
    'Someone else changed this delivery group after you opened this page',
  changedMessage: (name) => `Delivery group changed. Its name is ${name}`,
  dropCache: () => dropRecordNames(deliveryGroupsPath),
  changedAction: 'delivery-group-changed',
  recordType: 'deliveryGroups',
  readValues: readDeliveryGroup,
  ruleFor: (field) => deliveryGroupRules([])[field.id],
  buildFormPage: ({ field, values, formErrors }) =>
    buildFormPage({
      fieldIds: [field.id],
      values,
      formErrors,
      organisations: [],
      isPageHeading: true
    }),
  apiFieldsFor: (field) => apiFieldsFor([field.id]),
  changeDocument
})
