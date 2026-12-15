import { manageDataAssetAddress } from '../manage-paths.js'

export const section = 'related-resources'

export const relationshipsMember = 'dataAssetRelationships'

export const relationshipsInclude =
  'dataAssetRelationships,dataAssetRelationships.target'

export const maxRelationships = 100
export const relationshipsFull = `A data asset can have up to ${maxRelationships} related resources`

export const addPage = `${section}/add`
export const dataAssetPage = `${section}/add/data-asset`
export const webAddressPage = `${section}/add/web-address`

const idParameter = 'relationshipId'
export const removePage = `${section}/{${idParameter}}/remove`
export const removeParameter = idParameter

export const addedMessages = {
  RELATIONSHIP_ALREADY_RECORDED: {
    text: 'This data asset already has this relationship'
  },
  LIST_FULL: { text: relationshipsFull }
}

export function addAddress(identifier) {
  return manageDataAssetAddress(identifier, ...addPage.split('/'))
}
