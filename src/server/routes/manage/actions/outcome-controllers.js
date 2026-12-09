import Boom from '@hapi/boom'

import { relatedId } from '#/server/common/helpers/catalogue-api/json-api.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import { dataAssetHref } from '#/server/common/helpers/data-assets/summaries.js'
import { feedbackContact } from '#/server/common/helpers/feedback-contact.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import {
  createAddress,
  manageAddress,
  manageDataAssetAddress
} from '../manage-paths.js'
import {
  assertCanManage,
  dataAssetOptions,
  managerOptions
} from '../manage-route.js'
import { readManagedDataAsset } from '../sections/read-managed-data-asset.js'
import { outcomeKinds, takeOutcome } from './outcome-state.js'

/**
 * The pages that deprecating, retiring and deleting a data asset end on
 * (UI-PAGES.md section 5.19, UD23, interim decision 11): each is a confirmation
 * with a panel, what happens next, links to go on, the service's contact details
 * and a link to give feedback. Each shows only straight after the action, which
 * the server-side session records and the page then forgets (outcome-state.js),
 * so an address typed, a reload or the Back button never shows a confirmation for
 * something that didn't happen: the user goes to the overview instead, or to Your
 * data assets after a delete.
 */

const outcomeView = 'manage/actions/outcome'
const feedbackHref = '/report-a-problem'
const yourDataAssets = 'Go to your data assets'

function commonView(subject) {
  return { feedbackHref, ...feedbackContact(subject) }
}

function deprecatedPage({ identifier, title, replacement }) {
  const replacedBy = replacement ? ` by ${replacement}` : ''

  return {
    panelTitle: 'This data asset has been deprecated',
    panelText: title,
    paragraphs: [
      `Catalogue users can still find it, with a label saying it is being replaced${replacedBy}. You can still change it, and they see your changes straight away. You cannot publish it again, but you can retire it.`
    ],
    links: [
      {
        text: `Return to ${title}`,
        href: manageDataAssetAddress(identifier)
      },
      {
        text: `View ${title} in the catalogue`,
        href: dataAssetHref(identifier)
      },
      { text: yourDataAssets, href: manageAddress }
    ],
    ...commonView('deprecating a data asset')
  }
}

function retiredPage({ identifier, title }) {
  return {
    panelTitle: 'This data asset has been retired',
    panelText: title,
    paragraphs: [
      'Catalogue users can no longer find or see it. It cannot be changed or published again.'
    ],
    links: [
      {
        text: `Return to ${title}`,
        href: manageDataAssetAddress(identifier)
      },
      { text: yourDataAssets, href: manageAddress }
    ],
    ...commonView('retiring a data asset')
  }
}

/**
 * The outcome page of an action on a data asset that is still there: it has
 * the user's own page to return to, so it is "Page not found" for anyone who
 * doesn't manage the data asset, and for one that isn't in the state the action
 * leaves it in.
 * @param {object} options
 * @param {string} options.path - after the manage address
 * @param {string} options.kind - one of `outcomeKinds`
 * @param {string} options.state - the publication state the action leaves it in
 * @param {(details: { identifier: string, title: string, replacement?: string|null }) => object} options.build
 */
function dataAssetOutcome({ path, kind, state, build }) {
  return {
    method: 'GET',
    path: `${manageAddress}/{identifier}/${path}`,
    options: dataAssetOptions(),
    async handler(request, h) {
      const { identifier } = request.params
      const { body } = await readManagedDataAsset(request, { identifier })
      assertCanManage(request, body)

      // The outcome is consumed before the state check on purpose: a page that
      // is "Page not found" must not be shown later for the same action
      const outcome = takeOutcome(request, { kind, identifier })
      if (!outcome) {
        return redirectTo(h, manageDataAssetAddress(identifier))
      }
      if (relatedId(body.data, 'publicationState') !== state) {
        throw Boom.notFound()
      }

      const page = build({
        identifier,
        title: body.data.attributes.titleName,
        replacement: outcome.replacement
      })
      return h.view(outcomeView, { pageTitle: page.panelTitle, ...page })
    }
  }
}

export const deprecatedController = dataAssetOutcome({
  path: 'deprecated',
  kind: outcomeKinds.deprecated,
  state: publicationStates.deprecated,
  build: deprecatedPage
})

export const retiredController = dataAssetOutcome({
  path: 'retired',
  kind: outcomeKinds.retired,
  state: publicationStates.retired,
  build: retiredPage
})

/**
 * "Data asset [identifier] has been deleted": the data asset is gone, so nothing
 * can be read for it, and the identifier comes from the session, so the address
 * holds nothing. No call to the API at all.
 */
export const deletedController = {
  method: 'GET',
  path: `${manageAddress}/deleted`,
  options: managerOptions(),
  handler(request, h) {
    const outcome = takeOutcome(request, { kind: outcomeKinds.deleted })
    if (!outcome) {
      return redirectTo(h, manageAddress)
    }

    const canCreate = request.app.userCapabilities?.canCreateDataAssets === true
    return h.view(outcomeView, {
      pageTitle: `Data asset ${outcome.identifier} has been deleted`,
      panelTitle: `Data asset ${outcome.identifier} has been deleted`,
      panelText: null,
      paragraphs: ['Its identifier will not be used again.'],
      links: [
        { text: yourDataAssets, href: manageAddress },
        ...(canCreate
          ? [{ text: 'Create a data asset', href: createAddress }]
          : [])
      ],
      ...commonView('deleting a data asset')
    })
  }
}
