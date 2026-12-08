/**
 * Names for the IDs and codes on an administration page, because a page shows
 * names, never IDs or codes (UI-PAGES.md section 1). A name that isn't there
 * says so.
 */

export const nameNotAvailable = 'Name not available'

/**
 * @param {Map<string, string>} names - from a code or an ID to its name
 * @param {string} id - the code or ID
 * @returns {string} the name, or "Name not available"
 */
export function nameOrUnavailable(names, id) {
  return names.get(id) ?? nameNotAvailable
}
