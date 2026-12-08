import { manageDataAssetAddress } from '../manage-paths.js'

/**
 * The words and the codes the pages about related resources share (UI-PAGES.md
 * section 5.9). The wording is for the designer (UQ8).
 */

export const section = 'related-resources'

/**
 * The member of the data asset that holds its related resources. Relationships
 * are not material changes (the contract does not mark it `x-material`), so
 * saving one says that catalogue users see the change at once (UD15).
 */
export const relationshipsMember = 'dataAssetRelationships'

/**
 * What the pages need included to name each related resource, and its target
 * when the target is a data asset (a target the user can't see comes back as
 * its identifier only, A3).
 */
export const relationshipsInclude =
  'dataAssetRelationships,dataAssetRelationships.target'

/**
 * The most a data asset can have, from the data model and the contract, which
 * gives the same words. A test compares them.
 */
export const maxRelationships = 100
export const relationshipsFull = `A data asset can have up to ${maxRelationships} related resources`

export const addPage = `${section}/add`
export const dataAssetPage = `${section}/add/data-asset`
export const webAddressPage = `${section}/add/web-address`

const idParameter = 'relationshipId'
export const removePage = `${section}/{${idParameter}}/remove`
export const removeParameter = idParameter

/**
 * The messages of the errors the API gives for a relationship with no member
 * at fault, which both pages that add one can show.
 */
export const addedMessages = {
  RELATIONSHIP_ALREADY_RECORDED: {
    text: 'This data asset already has this relationship'
  },
  LIST_FULL: { text: relationshipsFull }
}

/**
 * Where the pages that add one lead back to the first, which asks how it is
 * related.
 * @param {string} identifier - a data asset's identifier
 */
export function addAddress(identifier) {
  return manageDataAssetAddress(identifier, ...addPage.split('/'))
}
