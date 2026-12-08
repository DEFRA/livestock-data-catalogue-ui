import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'

/**
 * A page that adds a record in a list of its own (a data service, an
 * information asset) and then links the data asset, or one of its records, to
 * it takes 2 calls (ADR 10, ADR 11): the record is added, which has no
 * revision, then the link is a change to the data asset and needs the revision
 * the page was opened at.
 *
 * The first call can't be undone. If the data asset was changed by someone else
 * meanwhile, the second is refused (412) and the record exists, so the user is
 * told it was added and sent to choose it: adding it again would only be
 * refused as a name already in use. Any other failure of the second call is for
 * the page's usual errors.
 */

/**
 * What the second call could not do because the data asset changed: the record
 * was added, and has not been linked. A page gives it a code of its own, to
 * show its own refusal page.
 */
export class AddedNotLinkedError extends CatalogueApiError {
  /**
   * @param {object} added
   * @param {string} added.code - the page's code for it, such as
   * `DATA_SERVICE_NOT_LINKED`
   * @param {string} added.type - the JSON:API type of the record that was added
   * @param {string} added.id - its ID
   * @param {string} added.title - its name, as the API saved it
   */
  constructor({ code, type, id, title }) {
    super({
      kind: errorKinds.refusal,
      code,
      status: 412,
      method: 'PATCH',
      errors: [{ code, status: '412' }]
    })
    this.title = title
    // What was saved, for the log: the record is in the catalogue
    this.savedRecord = { type, id }
  }
}

/**
 * Links to the record that has just been added.
 * @param {object} details
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} details.client
 * @param {{ body: { data: { id: string, attributes: object } } }} details.saved
 * - the API's answer to adding the record
 * @param {string} details.type - the JSON:API type of the record that was added
 * @param {string} details.titleMember - the attribute that names the record
 * @param {number} details.revision - the one the page was opened at
 * @param {string} details.path - the API path to change, built from checked
 * parts
 * @param {(id: string) => object} details.documentFor - the change: a JSON:API
 * document that links to the record with this ID
 * @param {import('joi').Schema} details.schema - checks the API's answer
 * @param {new (added: { title: string, id: string }) => AddedNotLinkedError} details.NotLinkedError
 * - the error for a data asset someone else changed first
 * @returns {Promise<{ body: object, savedRecord: { type: string, id: string } }>}
 * the API's answer to linking, and the record that was added, which is what the
 * log names
 * @throws {AddedNotLinkedError} when someone else changed the data asset first
 */
export async function linkAfterAdding({
  client,
  saved,
  type,
  titleMember,
  revision,
  path,
  documentFor,
  schema,
  NotLinkedError
}) {
  const { id, attributes } = saved.body.data

  try {
    const linked = await client.patch(path, {
      body: documentFor(id),
      revision,
      schema
    })

    return { ...linked, savedRecord: { type, id } }
  } catch (error) {
    if (
      error instanceof CatalogueApiError &&
      error.kind === errorKinds.revision
    ) {
      throw new NotLinkedError({ title: attributes[titleMember], id })
    }
    throw error
  }
}
