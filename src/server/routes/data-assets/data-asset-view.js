import {
  indexIncluded,
  relatedId
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { todayInLondon } from '#/server/common/helpers/london-date.js'
import { buildDistributionCards } from './data-asset-distributions.js'
import {
  buildRelatedGroups,
  findReplacement,
  isVisibleState
} from './data-asset-related.js'
import { buildSections } from './data-asset-sections.js'

const deprecatedState = 'DEPRECATED'
const manageAddress = '/manage/data-assets'

export function isVisibleDataAsset(document) {
  return isVisibleState(relatedId(document.data, 'publicationState'))
}

export function buildDataAssetPage(document, lists, today = todayInLondon()) {
  const { data } = document
  const state = relatedId(data, 'publicationState')
  const context = { data, included: indexIncluded(document), lists, today }
  const sections = buildSections(context)
  const distributions = buildDistributionCards(context)

  return {
    title: data.attributes.titleName,
    description: data.attributes.description,
    manageHref:
      data.meta?.permissions?.canManage === true
        ? `${manageAddress}/${data.id}`
        : null,
    isDeprecated: state === deprecatedState,
    replacement: findReplacement(context),
    sections,
    distributions,
    relatedGroups: buildRelatedGroups(context)
  }
}
