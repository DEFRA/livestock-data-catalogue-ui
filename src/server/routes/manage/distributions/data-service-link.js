import { dataAssetItemPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { distributionChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { withFlow } from '../questions/question-address.js'
import {
  AddedNotLinkedError,
  linkAfterAdding
} from '../questions/link-after-adding.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { section } from './distribution-words.js'

export const dataServiceNotLinked = 'DATA_SERVICE_NOT_LINKED'
const dataServiceType = 'dataServices'

export class DataServiceNotLinkedError extends AddedNotLinkedError {
  constructor({ title, id }) {
    super({ code: dataServiceNotLinked, type: dataServiceType, id, title })
  }
}

export async function addDataServiceAndLink({
  client,
  identifier,
  distributionId,
  revision,
  saved
}) {
  return linkAfterAdding({
    client,
    saved,
    type: dataServiceType,
    titleMember: 'titleName',
    revision,
    path: dataAssetItemPath(identifier, section, distributionId),
    documentFor: (id) => ({
      data: {
        type: 'distributions',
        id: distributionId,
        relationships: {
          dataService: { data: { type: dataServiceType, id } }
        }
      }
    }),
    schema: distributionChangedDocument,
    NotLinkedError: DataServiceNotLinkedError
  })
}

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
