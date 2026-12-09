import { relatedId } from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { referenceNames } from '#/server/common/helpers/data-assets/names.js'
import { linksFor } from '../manage-pages.js'
import { manageDataAssetAddress } from '../manage-paths.js'

/**
 * The pages that explain why the API refused deprecating, retiring or deleting
 * (UI-PAGES.md section 5.18, interim decision 7): nothing on a form is wrong, so
 * each is a page with a heading, an explanation and where to go on, never an
 * error message. The words are for the designer (UQ8).
 */

// The most data assets a refusal lists by name. The API counts the others the
// user can't see, which could be any number, so the list can't be unbounded
const maxListed = 20
// The titles are read this many at a time
const maxReadsAtOnce = 5
const unseenDataAsset = 'a data asset you do not manage'

function returnLink({ identifier, title }) {
  return {
    text: `Return to ${title}`,
    href: manageDataAssetAddress(identifier)
  }
}

/**
 * The name of the publication state the data asset is in now, read again,
 * because the page the user opened may be out of date.
 */
async function currentStateName(client, identifier) {
  const [{ body }, names] = await Promise.all([
    client.get(dataAssetPath(identifier), { schema: dataAssetDocument }),
    referenceNames(client, 'publicationStates')
  ])

  return names.get(relatedId(body.data, 'publicationState'))
}

/**
 * "You cannot [deprecate, retire or delete] [title]" (`INVALID_STATE_CHANGE`):
 * someone changed the data asset's state after the user opened the page.
 * @param {string} verb - "deprecate", "retire" or "delete"
 */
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

/**
 * "You cannot delete [title]" (`PUBLISHED_CANNOT_BE_DELETED`): it has been
 * published, so it can only be deprecated or retired.
 */
export function publishedRefusal(context) {
  return {
    heading: `You cannot delete ${context.title}`,
    paragraphs: [
      'It has been published, so it can only be deprecated or retired.'
    ],
    links: [returnLink(context)]
  }
}

/**
 * The title of a data asset the user can see, or null for any reason it can't be
 * read: they can't see it (the API answers that as it answers one that isn't
 * there), or the read failed. The refusal is already the answer, so one title
 * that can't be read is counted as one the user does not manage, never the
 * problem page.
 */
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

/**
 * Reads each title, no more than `maxReadsAtOnce` at the same time, so a refusal
 * that names many data assets can't send the API a burst of reads.
 */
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

/**
 * The data assets that link to the draft, as the page lists them: the title of
 * each the user can see, then "a data asset you do not manage" for each of the
 * others the API counts, bounded, with how many more there are.
 */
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

/**
 * "You cannot delete [title]" (`DRAFT_IS_LINKED`, D42): other data assets link
 * to it, so deleting it would break their links. The API lists the identifiers
 * of the ones the user can see, and counts the others, which the page names as
 * "a data asset you do not manage". The user can retire it instead.
 */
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
