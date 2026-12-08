import Boom from '@hapi/boom'

import { CatalogueApiError } from '#/server/common/helpers/catalogue-api/errors.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { referenceNames } from '#/server/common/helpers/data-assets/names.js'
import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'
import { linksFor } from '../manage-pages.js'
import { manageAddress } from '../manage-paths.js'
import { takeDraftAgain, takeManageMessage } from '../manage-message.js'
import { assertCanManage, dataAssetOptions } from '../manage-route.js'
import { buildSectionPage } from './section-view.js'

const invalidQueryParameter = 'INVALID_QUERY_PARAMETER'
const standardTemplate = 'manage/sections/section'

async function loadNames(client, listNames) {
  const lists = await Promise.all(
    listNames.map(async (name) => [name, await referenceNames(client, name)])
  )
  return Object.fromEntries(lists)
}

/**
 * Reads the data asset with what the section shows. What only managers may ask
 * for, such as the approver, is refused with 400 to anyone else: they manage no
 * such data asset, so for them the page doesn't exist.
 */
async function readDataAsset(request, spec, identifier) {
  try {
    return await request.catalogueApi.get(dataAssetPath(identifier), {
      query: spec.include ? { include: spec.include } : {},
      schema: dataAssetDocument
    })
  } catch (error) {
    if (
      spec.isManagerOnly &&
      error instanceof CatalogueApiError &&
      error.hasCode(invalidQueryParameter)
    ) {
      logSecurityEvent(
        request,
        'manage-page-refused',
        'A user asked for a manage page of a data asset they do not manage'
      )
      throw Boom.notFound()
    }
    throw error
  }
}

/**
 * The route of one section's summary (UI-PAGES.md section 5.4), at the manage
 * address and then the section's own address. It is "Page not found" for
 * anyone who doesn't manage the data asset, and for a data asset the API
 * refuses or doesn't know.
 * @param {import('../manage-sections.js').Section} section - a section whose
 * summary is built, so it has a `summary`
 */
export function sectionController(section) {
  const spec = section.summary
  if (!spec) {
    throw new TypeError(`The section ${section.path} has no summary to show`)
  }
  const template = spec.template ?? standardTemplate
  const buildPage = spec.buildPage ?? buildSectionPage

  return {
    method: 'GET',
    path: `${manageAddress}/{identifier}/${section.path}`,
    options: dataAssetOptions(),
    async handler(request, h) {
      const { identifier } = request.params
      // The data asset first, and who may see it, so what the section also
      // reads (the names, the people, the publication checks) is never read for
      // someone who doesn't manage it
      const { body } = await readDataAsset(request, spec, identifier)
      assertCanManage(request, body)

      const [names, extra] = await Promise.all([
        loadNames(request.catalogueApi, spec.listNames),
        spec.loadMore?.(request.catalogueApi, identifier)
      ])
      return h.view(
        template,
        buildPage({
          section,
          document: body,
          names,
          extra,
          links: linksFor(identifier),
          message: takeManageMessage(request),
          draftAgain: takeDraftAgain(request)
        })
      )
    }
  }
}
