import { linksFor } from '../manage-pages.js'
import { manageAddress } from '../manage-paths.js'
import { takeDraftAgain, takeManageMessage } from '../manage-message.js'
import { assertCanManage, dataAssetOptions } from '../manage-route.js'
import { loadNames, readManagedDataAsset } from './read-managed-data-asset.js'
import { buildSectionPage } from './section-view.js'

const standardTemplate = 'manage/sections/section'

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
      const { body } = await readManagedDataAsset(request, {
        identifier,
        include: spec.include,
        isManagerOnly: spec.isManagerOnly
      })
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
