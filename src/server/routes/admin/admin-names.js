export const nameNotAvailable = 'Name not available'

export function nameOrUnavailable(names, id) {
  return names.get(id) ?? nameNotAvailable
}
