/**
 * Logs that a catalogue administrator saved a record: one `info` line with a
 * fixed message, the ECS event fields, and identifiers only (the record's type
 * and ID, or a reference value's list and code). Never what was typed, a name
 * or description, nor anything about the user: the API records who made the
 * change in its own audit trail.
 * @param {import('@hapi/hapi').Request} request
 * @param {object} saved
 * @param {string} saved.action - a short, fixed name, such as
 * delivery-group-added
 * @param {Record<string, string>} saved.record - the identifiers, such as
 * `{ type: 'deliveryGroups', id }` or `{ list: 'domains', code: 'ANIMAL' }`
 */
export function logRecordSaved(request, { action, record }) {
  request.logger.info(
    {
      event: {
        kind: 'event',
        category: ['database'],
        type: ['change'],
        action,
        outcome: 'success'
      },
      record
    },
    'A catalogue administrator saved a change to the catalogue'
  )
}
