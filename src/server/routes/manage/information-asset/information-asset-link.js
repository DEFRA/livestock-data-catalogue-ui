import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { withFlow } from '../questions/question-address.js'
import {
  AddedNotLinkedError,
  linkAfterAdding
} from '../questions/link-after-adding.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { informationAssetMember, section } from './information-asset-words.js'

/**
 * Adding an information asset for a data asset takes 2 calls (UI-PAGES.md
 * section 5.8): the information asset is added in a list of its own, then the
 * data asset is linked to it (`linkAfterAdding`). If the data asset was changed
 * by someone else meanwhile, the user is told the information asset was added
 * and is sent to choose it, not to add it again.
 */

export const informationAssetNotLinked = 'INFORMATION_ASSET_NOT_LINKED'
const informationAssetType = 'informationAssets'

/**
 * What the second call could not do because the data asset changed: the
 * information asset was added, and has not been linked.
 */
export class InformationAssetNotLinkedError extends AddedNotLinkedError {
  /**
   * @param {object} added
   * @param {string} added.title - the information asset's name, as the API
   * saved it
   * @param {string} added.id - its ID
   */
  constructor({ title, id }) {
    super({
      code: informationAssetNotLinked,
      type: informationAssetType,
      id,
      title
    })
  }
}

/**
 * Links the data asset to the information asset that has just been added.
 * @param {object} details
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} details.client
 * @param {string} details.identifier - the data asset's
 * @param {number} details.revision - the one the page was opened at
 * @param {{ body: { data: { id: string, attributes: { name: string } } } }} details.saved
 * - the API's answer to adding the information asset
 * @returns {Promise<{ body: object, savedRecord: { type: string, id: string } }>}
 * the API's answer to linking, and the information asset that was added, which
 * is what the log names
 * @throws {InformationAssetNotLinkedError} when someone else changed the data
 * asset first
 */
export async function addInformationAssetAndLink({
  client,
  identifier,
  revision,
  saved
}) {
  return linkAfterAdding({
    client,
    saved,
    type: informationAssetType,
    titleMember: 'name',
    revision,
    path: dataAssetPath(identifier),
    documentFor: (id) => ({
      data: {
        type: 'dataAssets',
        id: identifier,
        relationships: {
          [informationAssetMember]: {
            data: { type: informationAssetType, id }
          }
        }
      }
    }),
    schema: dataAssetChangedDocument,
    NotLinkedError: InformationAssetNotLinkedError
  })
}

/**
 * The page that says the information asset was added and that it has not been
 * linked, with a link to the question that chooses it (UI-PAGES.md section
 * 5.18). The wording is for the designer (UQ8).
 * @param {{ identifier: string }} context
 * @param {{ error: InformationAssetNotLinkedError, flow: import('../questions/question-address.js').Flow }} details
 */
export function informationAssetAddedPage({ identifier }, { error, flow }) {
  return {
    heading: `${error.title} was added`,
    paragraphs: [
      `Someone else changed this data asset after you opened the page, so ${error.title} was not linked to it.`,
      'Choose it from the list of information assets.'
    ],
    links: [
      {
        text: 'Choose the information asset',
        href: withFlow(
          manageDataAssetAddress(identifier, section, 'choose'),
          flow
        )
      }
    ]
  }
}
