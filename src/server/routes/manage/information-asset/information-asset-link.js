import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { withFlow } from '../questions/question-address.js'
import {
  AddedNotLinkedError,
  linkAfterAdding
} from '../questions/link-after-adding.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { informationAssetMember, section } from './information-asset-words.js'

export const informationAssetNotLinked = 'INFORMATION_ASSET_NOT_LINKED'
const informationAssetType = 'informationAssets'

export class InformationAssetNotLinkedError extends AddedNotLinkedError {
  constructor({ title, id }) {
    super({
      code: informationAssetNotLinked,
      type: informationAssetType,
      id,
      title
    })
  }
}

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
