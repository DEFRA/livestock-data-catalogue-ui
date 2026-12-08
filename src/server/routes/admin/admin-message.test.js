import { rememberMessage, takeMessage } from './admin-message.js'

function fakeRequest() {
  const store = new Map()
  return {
    yar: {
      set: (key, value) => store.set(key, value),
      get: (key, clear) => {
        const value = store.get(key)
        if (clear) {
          store.delete(key)
        }
        return value
      }
    }
  }
}

describe('One-time messages', () => {
  test('Should give the message left for the next page, once', () => {
    const request = fakeRequest()

    rememberMessage(request, 'Organisation added. Its name is Example Agency')

    expect(takeMessage(request)).toBe(
      'Organisation added. Its name is Example Agency'
    )
    expect(takeMessage(request)).toBeNull()
  })

  test('Should give nothing when no message was left', () => {
    expect(takeMessage(fakeRequest())).toBeNull()
  })

  test.each([[42], [{ text: 'a' }], [['a']]])(
    'Should give nothing for something that is not text: %j',
    (value) => {
      const request = fakeRequest()
      request.yar.set('adminMessage', value)

      expect(takeMessage(request)).toBeNull()
    }
  )
})
