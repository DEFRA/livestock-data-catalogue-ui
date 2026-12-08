import { cardOf } from './distribution-cards.js'
import { findDistribution, nameOf } from './distribution-items.js'

/**
 * The cards of the distributions summary, and finding a distribution, for what a
 * page test can't easily reach: a code that the lists can't name, and a
 * distribution the API sent with nothing in it (UI-PAGES.md section 5.7).
 */

const id = '00000000-0000-4000-8000-000000000601'
const emptyLists = {
  distributionTypes: new Map(),
  accessMethods: new Map(),
  distributionFormats: new Map(),
  authenticationMethods: new Map(),
  licences: new Map()
}
const links = (path, params) =>
  `/x/${path.replace('{distributionId}', params.distributionId)}`

function card(distribution, extra = {}) {
  return cardOf({
    distribution,
    lists: emptyLists,
    included: new Map(),
    outstandingMembers: [],
    canChange: true,
    canRemove: true,
    links,
    ...extra
  })
}

const link = (type, linkedId) => ({ data: { type, id: linkedId } })

describe('#cardOf', () => {
  test('Should say "Name not available" for a code the lists cannot name, because an answer that was given is never shown as missing', () => {
    const { rows } = card({
      type: 'distributions',
      id,
      attributes: { name: 'Example API' },
      relationships: {
        distributionType: link('distributionTypes', 'NEW_TYPE'),
        accessMethod: link('accessMethods', 'NEW_METHOD'),
        distributionFormat: link('distributionFormats', 'NEW_FORMAT'),
        authenticationMethod: link('authenticationMethods', 'NEW_AUTH'),
        licence: link('licences', 'NEW_LICENCE')
      }
    })

    expect(
      Object.fromEntries(
        rows
          .filter(({ key }) =>
            [
              'Type',
              'Access method',
              'Format',
              'Authentication',
              'Licence'
            ].includes(key)
          )
          .map(({ key, text }) => [key, text])
      )
    ).toEqual({
      Type: 'Name not available',
      'Access method': 'Name not available',
      Format: 'Name not available',
      Authentication: 'Name not available',
      Licence: 'Name not available'
    })
  })

  test('Should name a distribution that has no name "This distribution", and offer what it can', () => {
    const { title, rows, actions } = card({ type: 'distributions', id })

    expect(title).toBe('This distribution')
    expect(rows.find(({ key }) => key === 'Name').text).toBe(
      'This distribution'
    )
    expect(actions).toEqual([
      {
        text: 'Remove',
        href: `/x/distributions/{distributionId}/remove`.replace(
          '{distributionId}',
          id
        ),
        visuallyHiddenText: 'distribution'
      }
    ])
  })

  test('Should leave out the Remove action when the distribution cannot be removed, and the Change links when the data asset cannot change', () => {
    const { rows, actions } = card(
      { type: 'distributions', id, attributes: { name: 'Example API' } },
      { canChange: false, canRemove: false }
    )

    expect(actions).toEqual([])
    expect(rows.every(({ changeHref }) => !changeHref)).toBe(true)
  })

  test('Should say a distribution is incomplete only when a check is outstanding for it', () => {
    const distribution = {
      type: 'distributions',
      id,
      attributes: { name: 'Example API' }
    }

    expect(card(distribution).isIncomplete).toBe(false)
    expect(
      card(distribution, {
        outstandingMembers: [`distributions/${id}/licence`]
      }).isIncomplete
    ).toBe(true)
    expect(
      card(distribution, {
        outstandingMembers: [
          'distributions/00000000-0000-4000-8000-000000000999/licence'
        ]
      }).isIncomplete
    ).toBe(false)
    expect(
      card(distribution, { outstandingMembers: ['distributions'] }).isIncomplete
    ).toBe(false)
  })
})

describe('#findDistribution and #nameOf', () => {
  const resource = {
    type: 'distributions',
    id,
    attributes: { name: 'Example API' }
  }
  const data = {
    relationships: { distributions: { data: [{ type: 'distributions', id }] } }
  }

  const request = () => ({ logger: { warn: vi.fn() } })

  test('Should find a distribution of the data asset by its ID, and log nothing', () => {
    const included = new Map([[`distributions:${id}`, resource]])
    const asked = request()

    expect(
      findDistribution({
        data,
        included,
        params: { distributionId: id },
        request: asked
      })
    ).toBe(resource)
    expect(asked.logger.warn).not.toHaveBeenCalled()
  })

  test.each([
    [
      'one that is not in the data asset',
      new Map([[`distributions:${id}`, resource]]),
      '00000000-0000-4000-8000-000000000999'
    ],
    ['one the API did not include', new Map(), id]
  ])(
    'Should refuse %s, and log a security event that holds no ID or name',
    (_name, included, distributionId) => {
      const asked = request()

      expect(() =>
        findDistribution({
          data,
          included,
          params: { distributionId },
          request: asked
        })
      ).toThrow('Not Found')
      expect(asked.logger.warn).toHaveBeenCalledOnce()
      const [fields, message] = asked.logger.warn.mock.calls[0]
      expect(fields.event).toMatchObject({
        action: 'manage-page-refused',
        outcome: 'failure'
      })
      expect(`${JSON.stringify(fields)} ${message}`).not.toMatch(
        new RegExp(`${distributionId}|Example`)
      )
    }
  )

  test('Should call a distribution by its name, or "this distribution" when it has none', () => {
    expect(nameOf(resource)).toBe('Example API')
    expect(nameOf({ type: 'distributions', id })).toBe('this distribution')
  })
})
