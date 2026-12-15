import { statusCodes } from '#/server/common/constants/status-codes.js'
import { CatalogueApiError } from '#/server/common/helpers/catalogue-api/errors.js'
import { dataAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { organisationsPath } from '#/server/common/helpers/forms/api-paths.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'
import {
  addRecord,
  loadNamedRecords
} from '#/server/common/helpers/forms/form-records.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import {
  createAddress,
  manageAddress,
  manageDataAssetAddress
} from '../manage-paths.js'
import { rememberManageMessage } from '../manage-message.js'
import { mayHaveSaved, mayNotHaveSavedPage } from '../manage-problem.js'
import { refusalPage } from '../manage-refusal.js'
import { createOptions } from '../manage-route.js'
import {
  createApiFields,
  createFieldIds,
  createRules
} from './create-fields.js'
import { buildCreateView } from './create-view.js'

const dataAssetsPath = '/v1/data-assets'
const formFields = Object.fromEntries(
  createFieldIds.map((id) => [id, formField])
)
const personNotRegistered = 'PERSON_NOT_REGISTERED'
const identifiersExhausted = 'IDENTIFIERS_EXHAUSTED'

function showForm(h, view) {
  const response = h.view('manage/form', buildCreateView(view))
  return view.formErrors ? response.code(statusCodes.badRequest) : response
}

function notRegisteredPage(h) {
  return refusalPage(
    h,
    {
      heading: 'You cannot create a data asset yet',
      paragraphs: [
        'You need to be registered in the catalogue before you can create a data asset. Ask a catalogue administrator to register you.'
      ],
      links: [{ text: 'Go to your data assets', href: manageAddress }]
    },
    statusCodes.forbidden
  )
}

function identifiersExhaustedPage(h) {
  return refusalPage(h, {
    heading: 'You cannot create a data asset',
    paragraphs: [
      'No data asset identifiers are left. Contact the catalogue team.'
    ],
    links: [{ text: 'Report a problem', href: '/report-a-problem' }]
  })
}

function isRegisteredPerson(request) {
  return typeof request.app.userCapabilities.personId === 'string'
}

function createDocument(values) {
  return {
    data: {
      type: 'dataAssets',
      attributes: {
        titleName: values.titleName,
        description: values.description
      },
      relationships: {
        organisation: {
          data: { type: 'organisations', id: values.organisation }
        }
      }
    }
  }
}

function pageForRefusal(request, h, error) {
  if (error instanceof CatalogueApiError) {
    if (error.hasCode(personNotRegistered)) {
      return notRegisteredPage(h)
    }
    if (error.hasCode(identifiersExhausted)) {
      return identifiersExhaustedPage(h)
    }
    if (mayHaveSaved(error)) {
      return mayNotHaveSavedPage(
        request,
        h,
        error,
        'Your data asset may not have been created. Check Your data assets before you try again.'
      )
    }
  }

  throw error
}

export const createPageController = {
  method: 'GET',
  path: createAddress,
  options: createOptions(),
  async handler(request, h) {
    if (!isRegisteredPerson(request)) {
      return notRegisteredPage(h)
    }

    const organisations = await loadNamedRecords(
      request.catalogueApi,
      organisationsPath
    )
    return showForm(h, { values: {}, formErrors: null, organisations })
  }
}

export const createController = {
  method: 'POST',
  path: createAddress,
  options: createOptions({ form: formFields }),
  async handler(request, h) {
    if (!isRegisteredPerson(request)) {
      return notRegisteredPage(h)
    }

    const organisations = await loadNamedRecords(
      request.catalogueApi,
      organisationsPath
    )

    try {
      return await addRecord({
        request,
        rules: createRules(organisations.map(({ id }) => id)),
        fieldIds: createFieldIds,
        path: dataAssetsPath,
        createBody: createDocument,
        schema: dataAssetDocument,
        apiFields: createApiFields(),
        showForm: (formErrors) =>
          showForm(h, { values: request.payload, formErrors, organisations }),
        finish: (_values, body) => {
          rememberManageMessage(
            request,
            `Data asset created. Its identifier is ${body.data.id}`
          )
          return redirectTo(h, manageDataAssetAddress(body.data.id))
        }
      })
    } catch (error) {
      return pageForRefusal(request, h, error)
    }
  }
}
