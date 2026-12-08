import { findRecordInDataAsset } from './record-in-data-asset.js'

/**
 * Finding the record a page about one of a data asset's records is for
 * (UI-PAGES.md sections 5.7 and 5.9).
 */

const id = '00000000-0000-4000-8000-000000000901'
const record = { type: 'dataAssetRelationships', id, attributes: {} }
const data = {
  relationships: {
    dataAssetRelationships: { data: [{ type: 'dataAssetRelationships', id }] }
  }
}
const kind = {
  member: 'dataAssetRelationships',
  parameter: 'relationshipId',
  what: 'a related resource'
}
const request = () => ({ logger: { warn: vi.fn() } })

describe('#findRecordInDataAsset', () => {
  test('Should find the record of the data asset that the address names, and log nothing', () => {
    const asked = request()
    const included = new Map([[`dataAssetRelationships:${id}`, record]])

    expect(
      findRecordInDataAsset(
        { data, included, params: { relationshipId: id }, request: asked },
        kind
      )
    ).toBe(record)
    expect(asked.logger.warn).not.toHaveBeenCalled()
  })

  test.each([
    [
      'one that is not in the data asset',
      new Map([[`dataAssetRelationships:${id}`, record]]),
      '00000000-0000-4000-8000-000000000999'
    ],
    ['one the API did not include', new Map(), id]
  ])(
    'Should refuse %s with "Page not found", and log a security event that names the kind of record and holds no ID',
    (_name, included, relationshipId) => {
      const asked = request()

      expect(() =>
        findRecordInDataAsset(
          { data, included, params: { relationshipId }, request: asked },
          kind
        )
      ).toThrow('Not Found')
      const [fields, message] = asked.logger.warn.mock.calls[0]
      expect(fields.event).toMatchObject({
        action: 'manage-page-refused',
        outcome: 'failure'
      })
      expect(message).toBe(
        'A user asked for a page about a related resource that is not in the data asset'
      )
      expect(JSON.stringify(fields)).not.toContain(relationshipId)
    }
  )
})
