import { relationshipsOf, targetOf } from './related-target.js'

/**
 * What a related resource is called (UI-PAGES.md section 5.9).
 */

const included = new Map([
  [
    'dataAssets:DA11112',
    { type: 'dataAssets', id: 'DA11112', attributes: { titleName: 'Example' } }
  ],
  ['dataAssets:DA11115', { type: 'dataAssets', id: 'DA11115' }]
])

function relationship(target, hasLinkage = true) {
  return {
    type: 'dataAssetRelationships',
    id: 'r1',
    attributes: { targetResourceIdentifier: target },
    relationships: {
      target: {
        data: hasLinkage ? { type: 'dataAssets', id: target } : null
      }
    }
  }
}

describe('#targetOf', () => {
  test('Should call a data asset the user can see by its title and identifier, and never link it', () => {
    expect(targetOf(relationship('DA11112'), included)).toEqual({
      label: 'Example (DA11112)',
      href: null
    })
  })

  test.each([
    ['one the API gave with no title', 'DA11115'],
    ['one the API did not include', 'DA11116']
  ])('Should call %s by its identifier only', (_name, identifier) => {
    expect(targetOf(relationship(identifier), included)).toEqual({
      label: identifier,
      href: null
    })
  })

  test('Should link an https address, and show any other address as text', () => {
    expect(
      targetOf(relationship('https://www.example.gov.uk/a', false), included)
    ).toEqual({
      label: 'https://www.example.gov.uk/a',
      href: 'https://www.example.gov.uk/a'
    })
    expect(
      targetOf(relationship('http://www.example.gov.uk/a', false), included)
    ).toEqual({ label: 'http://www.example.gov.uk/a', href: null })
    expect(
      targetOf(
        relationship('https://user:secret@www.example.gov.uk/a', false),
        included
      ).href
    ).toBeNull()
  })

  test('Should have no name for a relationship with no target, rather than fail', () => {
    expect(
      targetOf({ type: 'dataAssetRelationships', id: 'r1' }, included)
    ).toEqual({ label: '', href: null })
  })
})

describe('#relationshipsOf', () => {
  test('Should give the relationships the API included, in order', () => {
    const first = relationship('https://www.example.gov.uk/a', false)
    const data = {
      relationships: {
        dataAssetRelationships: {
          data: [{ type: 'dataAssetRelationships', id: 'r1' }]
        }
      }
    }

    expect(
      relationshipsOf(data, new Map([['dataAssetRelationships:r1', first]]))
    ).toEqual([first])
  })
})
