import { errorCode } from './error-code.js'

describe('#errorCode', () => {
  test.each([
    [
      "an OAuth error, such as Entra ID's invalid_grant",
      { error: 'invalid_grant' },
      'invalid_grant'
    ],
    [
      'a library error code',
      { code: 'OAUTH_RESPONSE_BODY_ERROR' },
      'OAUTH_RESPONSE_BODY_ERROR'
    ],
    [
      'a network error code on its cause',
      { cause: { code: 'ECONNREFUSED' } },
      'ECONNREFUSED'
    ],
    ['the kind of error, when there is no code', {}, 'Error']
  ])('gives %s', (_scenario, properties, expected) => {
    const error = Object.assign(new Error('fake-secret-detail'), properties)

    expect(errorCode(error)).toBe(expected)
  })

  test('prefers the OAuth error over the library code', () => {
    const error = Object.assign(new Error('fake-secret-detail'), {
      error: 'invalid_grant',
      code: 'OAUTH_RESPONSE_BODY_ERROR'
    })

    expect(errorCode(error)).toBe('invalid_grant')
  })

  test.each([
    ['text with spaces', 'fake secret detail'],
    ['text that is too long', 'a'.repeat(65)],
    ['text with other characters', 'fake<script>'],
    ['an empty string', ''],
    ['a number', 400],
    ['an object', { detail: 'fake-secret-detail' }]
  ])(
    'ignores a code that is %s, so details never get through',
    (_scenario, code) => {
      const error = Object.assign(new Error('fake-secret-detail'), {
        error: code,
        code,
        cause: { code }
      })
      error.name = code

      expect(errorCode(error)).toBe('unknown')
    }
  )

  test.each([
    ['nothing', undefined],
    ['null', null],
    ['a string', 'fake-secret-detail'],
    ['an object with no error details', {}]
  ])('gives "unknown" for %s', (_scenario, error) => {
    expect(errorCode(error)).toBe('unknown')
  })

  test('never includes the error message', () => {
    const error = new Error('fake-secret-detail')

    expect(errorCode(error)).not.toContain('fake-secret-detail')
  })
})
