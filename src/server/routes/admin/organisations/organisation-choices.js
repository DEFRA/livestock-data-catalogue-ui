import { nameOrUnavailable } from '../admin-names.js'
import { loadNamedRecords } from '#/server/common/helpers/forms/form-records.js'
import { noParent } from './organisation-fields.js'
import { organisationsPath } from './organisation-paths.js'
import { getReferenceList } from '#/server/common/helpers/catalogue-api/reference-data.js'

export async function loadOrganisationChoices(client, { types, parents }) {
  const [typeValues, organisations] = await Promise.all([
    types ? getReferenceList(client, 'organisationTypes') : [],
    parents ? loadNamedRecords(client, organisationsPath) : []
  ])

  return {
    types: typeValues.map(({ id, name }) => ({ id, name })),
    organisations
  }
}

export function allowListsOf({ types, organisations }) {
  return {
    typeCodes: types.map(({ id }) => id),
    organisationIds: organisations.map(({ id }) => id)
  }
}

function nameIn(list, id) {
  return nameOrUnavailable(
    new Map(list.map((item) => [item.id, item.name])),
    id
  )
}

export function savedChoiceName(field, saved, choices) {
  switch (field.id) {
    case 'organisationType':
      return nameIn(choices.types, saved)
    case 'parentOrganisation':
      return saved === noParent ? 'None' : nameIn(choices.organisations, saved)
    default:
      return undefined
  }
}
