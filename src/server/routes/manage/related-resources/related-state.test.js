import {
  forgetRelatedAnswers,
  keepRelatedAnswers,
  keptRelatedAnswers
} from './related-state.js'

/**
 * What the first page of adding a related resource keeps in the session
 * (UI-PAGES.md section 5.9).
 */

function requestFor(identifier, stored = {}) {
  return {
    params: { identifier },
    yar: {
      get: (key) => stored[key],
      set: (key, value) => {
        stored[key] = value
      },
      clear: (key) => {
        delete stored[key]
      }
    }
  }
}

describe('The kept answers', () => {
  const answers = { relationshipType: 'REPLACES', isInCatalogue: 'yes' }

  test('Should keep the answers for the data asset, and give them back for it', () => {
    const request = requestFor('DA11111')

    keepRelatedAnswers(request, answers)

    expect(keptRelatedAnswers(request)).toEqual(answers)
  })

  test('Should keep nothing but strings, whatever the answers have', () => {
    const stored = {}

    keepRelatedAnswers(requestFor('DA11111', stored), {
      ...answers,
      anythingElse: 'x'
    })

    expect(stored.relatedResource).toEqual({
      dataAsset: 'DA11111',
      ...answers
    })
  })

  test('Should give nothing back for another data asset, or when nothing was kept', () => {
    const stored = {}
    keepRelatedAnswers(requestFor('DA11111', stored), answers)

    expect(keptRelatedAnswers(requestFor('DA11112', stored))).toBeNull()
    expect(keptRelatedAnswers(requestFor('DA11111'))).toBeNull()
  })

  test.each([
    ['a type that is not text', { relationshipType: 1, isInCatalogue: 'yes' }],
    [
      'an answer that is not text',
      { relationshipType: 'REPLACES', isInCatalogue: true }
    ]
  ])('Should give nothing back when what is kept has %s', (_name, kept) => {
    const request = requestFor('DA11111', {
      relatedResource: { dataAsset: 'DA11111', ...kept }
    })

    expect(keptRelatedAnswers(request)).toBeNull()
  })

  test('Should forget what was kept', () => {
    const request = requestFor('DA11111')
    keepRelatedAnswers(request, answers)

    forgetRelatedAnswers(request)

    expect(keptRelatedAnswers(request)).toBeNull()
  })
})
