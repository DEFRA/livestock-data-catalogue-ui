import { vi } from 'vitest'

import { logRecordSaved } from './record-saved-event.js'

describe('#logRecordSaved', () => {
  test('Should log one info line with a fixed message, the event fields and the identifiers', () => {
    const info = vi.fn()

    logRecordSaved(
      { logger: { info } },
      {
        action: 'delivery-group-added',
        record: { type: 'deliveryGroups', id: 'example-id' }
      }
    )

    expect(info).toHaveBeenCalledExactlyOnceWith(
      {
        event: {
          kind: 'event',
          category: ['database'],
          type: ['change'],
          action: 'delivery-group-added',
          outcome: 'success'
        },
        record: { type: 'deliveryGroups', id: 'example-id' }
      },
      'A catalogue administrator saved a change to the catalogue'
    )
  })
})
