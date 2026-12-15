import {
  relatedId,
  relatedResource,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import {
  formatByteSize,
  isHttpsAddress
} from '#/server/common/helpers/format-values.js'
import {
  addressRow,
  compact,
  linkRow,
  nameIn,
  textRow
} from './data-asset-rows.js'

const fallbackName = 'Distribution'

export function formatText(format) {
  if (!format) {
    return undefined
  }
  return format.mediaType ? `${format.name} (${format.mediaType})` : format.name
}

function licenceRow(licence) {
  if (!licence) {
    return null
  }

  const text = licence.versionNumber
    ? `${licence.name} ${licence.versionNumber}`
    : licence.name
  return isHttpsAddress(licence.reference)
    ? linkRow('Licence', licence.reference, text)
    : textRow('Licence', text)
}

function distributionRows(distribution, included, lists) {
  const attributes = distribution.attributes ?? {}
  const dataService = relatedResource(distribution, 'dataService', included)

  return compact([
    textRow('Description', attributes.description),
    textRow(
      'Type',
      nameIn(
        lists.distributionTypes,
        relatedId(distribution, 'distributionType')
      )
    ),
    textRow(
      'Access method',
      nameIn(lists.accessMethods, relatedId(distribution, 'accessMethod'))
    ),
    textRow(
      'Format',
      formatText(
        lists.distributionFormats.get(
          relatedId(distribution, 'distributionFormat')
        )
      )
    ),
    textRow(
      'Authentication',
      nameIn(
        lists.authenticationMethods,
        relatedId(distribution, 'authenticationMethod')
      )
    ),
    licenceRow(lists.licences.get(relatedId(distribution, 'licence'))),
    textRow('Version', attributes.versionNumber),
    textRow('Data service', dataService?.attributes?.titleName),
    addressRow('Access link', attributes.accessReference),
    addressRow('Download link', attributes.downloadReference),
    textRow('Broker', attributes.brokerReference),
    textRow('Topic', attributes.topicName),
    textRow('Size', formatByteSize(attributes.byteSizeQuantity))
  ])
}

export function buildDistributionCards({ data, included, lists }) {
  return relatedResources(data, 'distributions', included).map(
    (distribution) => ({
      name:
        typeof distribution.attributes?.name === 'string' &&
        distribution.attributes.name
          ? distribution.attributes.name
          : fallbackName,
      rows: distributionRows(distribution, included, lists)
    })
  )
}
