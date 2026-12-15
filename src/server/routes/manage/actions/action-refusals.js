import { relatedId } from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { referenceNames } from '#/server/common/helpers/data-assets/names.js'
import { linksFor } from '../manage-pages.js'
import { manageDataAssetAddress } from '../manage-paths.js'

const maxListed = 20
const maxReadsAtOnce = 5
const unseenDataAsset = 'a data asset you do not manage'

function returnLink({ identifier, title }) {
  return {
    text: `Return to ${title}`,
    href: manageDataAssetAddress(identifier)
  }
}

async function currentStateName(client, identifier) {
  const [{ body }, names] = await Promise.all([
    client.get(dataAssetPath(identifier), { schema: dataAssetDocument }),
    referenceNames(client, 'publicationStates')
  ])

  return names.get(relatedId(body.data, 'publicationState'))
}

export function stateRefusal(verb) {
  return async (context, { client }) => {
    const state = await currentStateName(client, context.identifier)
    const changed = 'Someone may have changed it since you opened the page.'

    return {
      heading: `You cannot ${verb} ${context.title}`,
      paragraphs: [state ? `${changed} It is now ${state}.` : changed],
      links: [returnLink(context)]
    }
  }
}

export function publishedRefusal(context) {
  return {
    heading: `You cannot delete ${context.title}`,
    paragraphs: [
      'It has been published, so it can only be deprecated or retired.'
    ],
    links: [returnLink(context)]
  }
}

async function titleOfVisible(client, identifier) {
  try {
    const { body } = await client.get(dataAssetPath(identifier), {
      schema: dataAssetDocument
    })
    return body.data.attributes.titleName
  } catch {
    return null
  }
}

function titlesOf(client, identifiers) {
  const groups = Array.from(
    { length: Math.ceil(identifiers.length / maxReadsAtOnce) },
    (_unused, index) =>
      identifiers.slice(index * maxReadsAtOnce, (index + 1) * maxReadsAtOnce)
  )

  return groups.reduce(
    async (done, group) => [
      ...(await done),
      ...(await Promise.all(
        group.map((identifier) => titleOfVisible(client, identifier))
      ))
    ],
    Promise.resolve([])
  )
}

async function linkingDataAssets(client, { dataAssetIdentifiers, count }) {
  const titles = await titlesOf(
    client,
    dataAssetIdentifiers.slice(0, maxListed)
  )
  const items = [
    ...titles.map((title) => title ?? unseenDataAsset),
    ...Array.from({ length: Math.min(count, maxListed) }, () => unseenDataAsset)
  ]
  const shown = items.slice(0, maxListed)
  const more = dataAssetIdentifiers.length + count - shown.length

  return more > 0 ? [...shown, `and ${more} more`] : shown
}

export async function linkedDraftRefusal(context, { error, client }) {
  const linked = error.errors.find(({ code }) => code === 'DRAFT_IS_LINKED')
  const list = await linkingDataAssets(client, {
    dataAssetIdentifiers: linked?.dataAssetIdentifiers ?? [],
    count: linked?.otherDataAssetCount ?? 0
  })
  const canRetire = context.data.meta?.permissions?.canRetire === true
  const retire = canRetire ? linksFor(context.identifier)('retire') : null

  return {
    heading: `You cannot delete ${context.title}`,
    paragraphs: [
      `Other data assets link to ${context.title}, so deleting it would break their links:`
    ],
    list,
    closing: [
      'You can retire it instead. A catalogue administrator can remove the links.'
    ],
    links: [
      ...(retire ? [{ text: `Retire ${context.title}`, href: retire }] : []),
      returnLink(context)
    ]
  }
}
