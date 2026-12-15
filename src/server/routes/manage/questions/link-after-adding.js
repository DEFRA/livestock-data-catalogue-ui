import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'

export class AddedNotLinkedError extends CatalogueApiError {
  constructor({ code, type, id, title }) {
    super({
      kind: errorKinds.refusal,
      code,
      status: 412,
      method: 'PATCH',
      errors: [{ code, status: '412' }]
    })
    this.title = title
    this.savedRecord = { type, id }
  }
}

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
