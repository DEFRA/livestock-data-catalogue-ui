import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import { dataAssetItemPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { distributionChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { withFlow } from '../questions/question-address.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { section } from './distribution-words.js'

/**
 * Adding a data service for a distribution takes 2 calls (UI-PAGES.md section
 * 5.7): the data service is added in a list of its own, which has no revision,
 * then the distribution is linked to it, which is a change to the data asset
 * and needs the revision the page was opened at.
 *
 * The first call can't be undone. If the data asset was changed by someone else
 * meanwhile, the second is refused (412) and the data service exists, so the user
 * is told it was added and sent to choose it: adding it again would only be
 * refused as a title already in use. Any other failure of the second call is for
 * the page's usual errors.
 */

export const dataServiceNotLinked = 'DATA_SERVICE_NOT_LINKED'

/**
 * What the second call could not do because the data asset changed: the data
 * service was added, and has not been linked.
 */
export class DataServiceNotLinkedError extends CatalogueApiError {
  /**
   * @param {object} added
   * @param {string} added.title - the data service's title, as the API saved it
   * @param {string} added.id - its ID
   */
  constructor({ title, id }) {
    super({
      kind: errorKinds.refusal,
      code: dataServiceNotLinked,
      status: 412,
      method: 'PATCH',
      errors: [{ code: dataServiceNotLinked, status: '412' }]
    })
    this.title = title
    // What was saved, for the log: the data service is in the catalogue
    this.savedRecord = { type: 'dataServices', id }
  }
}

/**
 * Links a distribution to the data service that has just been added.
 * @param {object} details
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} details.client
 * @param {string} details.identifier - the data asset's
 * @param {string} details.distributionId - checked as a UUID by the route
 * @param {number} details.revision - the one the page was opened at
 * @param {{ body: { data: { id: string, attributes: { titleName: string } } } }} details.saved
 * - the API's answer to adding the data service
 * @returns {Promise<{ body: object, savedRecord: { type: string, id: string } }>}
 * the API's answer to linking, and the data service that was added, which is
 * what the log names
 * @throws {DataServiceNotLinkedError} when someone else changed the data asset
 * first
 */
export async function addDataServiceAndLink({
  client,
  identifier,
  distributionId,
  revision,
  saved
}) {
  const { id, attributes } = saved.body.data

  try {
    const linked = await client.patch(
      dataAssetItemPath(identifier, section, distributionId),
      {
        body: {
          data: {
            type: 'distributions',
            id: distributionId,
            relationships: {
              dataService: { data: { type: 'dataServices', id } }
            }
          }
        },
        revision,
        schema: distributionChangedDocument
      }
    )

    return { ...linked, savedRecord: { type: 'dataServices', id } }
  } catch (error) {
    if (
      error instanceof CatalogueApiError &&
      error.kind === errorKinds.revision
    ) {
      throw new DataServiceNotLinkedError({ title: attributes.titleName, id })
    }
    throw error
  }
}

/**
 * The page that says the data service was added and that it has not been
 * linked, with a link to the question that chooses it (UI-PAGES.md section
 * 5.18). The wording is for the designer (UQ8).
 * @param {string} distributionName
 * @param {string} distributionId
 * @returns {(context: { identifier: string }, details: { error: DataServiceNotLinkedError, flow: import('../questions/question-address.js').Flow }) => object}
 */
export function dataServiceAddedPage(distributionName, distributionId) {
  return ({ identifier }, { error, flow }) => ({
    heading: `${error.title} was added`,
    paragraphs: [
      `Someone else changed this data asset after you opened the page, so ${error.title} was not linked to ${distributionName}.`,
      'Choose it from the list of data services.'
    ],
    links: [
      {
        text: `Choose the data service for ${distributionName}`,
        href: withFlow(
          manageDataAssetAddress(
            identifier,
            section,
            distributionId,
            'data-service'
          ),
          flow
        )
      }
    ]
  })
}
