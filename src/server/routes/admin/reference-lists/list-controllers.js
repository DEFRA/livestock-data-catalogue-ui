import Joi from 'joi'

import { getReferenceList } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { adminOptions } from '../admin-route.js'
import { takeMessage } from '../admin-message.js'
import {
  listSlugs,
  pageForSlug,
  referenceListPages,
  referenceListsAddress
} from './reference-list-catalogue.js'
import { buildListView, buildOverviewView } from './reference-list-view.js'

/**
 * Every reference list, with how many values it has and whether values can be
 * added (UI-PAGES.md section 6.5). The lists are kept for 5 minutes in each
 * instance's memory (UD11), so this makes few calls to the API, and the 16 it
 * needs are asked for at the same time.
 */
export const referenceListsController = {
  method: 'GET',
  path: referenceListsAddress,
  options: adminOptions(),
  async handler(request, h) {
    const client = request.catalogueApi
    const lists = await Promise.all(
      referenceListPages.map(async (page) => ({
        page,
        count: (await getReferenceList(client, page.key)).length
      }))
    )

    return h.view('admin/reference-lists/overview', buildOverviewView(lists))
  }
}

/**
 * One reference list: every value, with the success message of the last add.
 * An address that isn't one of the 16 lists is "Page not found" without
 * calling the API.
 */
export const referenceListController = {
  method: 'GET',
  path: `${referenceListsAddress}/{list}`,
  options: adminOptions({
    params: { list: Joi.string().valid(...listSlugs) }
  }),
  async handler(request, h) {
    const page = pageForSlug(request.params.list)
    const values = await getReferenceList(request.catalogueApi, page.key)

    return h.view(
      'admin/reference-lists/list',
      buildListView({ page, values, message: takeMessage(request) })
    )
  }
}
