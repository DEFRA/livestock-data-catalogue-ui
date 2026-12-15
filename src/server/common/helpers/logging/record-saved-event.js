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
    'A user saved a change to the catalogue'
  )
}
