import { safeError, safeErrorLike } from './safe-error.js'

const fakeToken = 'eyJfake.token.value'

function errorWithMessage(message, properties = {}) {
  return Object.assign(new Error(message), properties)
}

describe('#safeError', () => {
  test('keeps the type, a safe code and the stack frames', () => {
    const error = errorWithMessage(`Token ${fakeToken} was refused`, {
      error: 'invalid_grant'
    })

    const result = safeError(error)

    expect(result.type).toBe('Error')
    expect(result.code).toBe('invalid_grant')
    expect(result.stack).toMatch(/^\s+at /)
    expect(Object.keys(result).sort()).toEqual(['code', 'stack', 'type'])
  })

  test('never keeps the message, even when it is on several lines', () => {
    const error = errorWithMessage(
      `first line ${fakeToken}\nsecond line fake-name\n    at fake-frame-in-the-message`
    )

    const { stack } = safeError(error)

    expect(JSON.stringify(safeError(error))).not.toContain(fakeToken)
    expect(JSON.stringify(safeError(error))).not.toContain('fake-name')
    expect(stack.split('\n').every((line) => /^\s+at /.test(line))).toBe(true)
  })

  test('leaves the first line of the stack out, because it holds the message', () => {
    const error = errorWithMessage('fake-secret-detail')

    expect(safeError(error).stack).not.toContain('fake-secret-detail')
    expect(safeError(error).stack).not.toMatch(/^Error/)
  })

  test('uses the name of the error class as the type', () => {
    class FakeFailure extends Error {}

    expect(safeError(new FakeFailure('fake-secret-detail')).type).toBe(
      'FakeFailure'
    )
  })

  test('falls back to "Error" when the class name is not safe to log', () => {
    const error = errorWithMessage('fake-secret-detail')
    Object.defineProperty(error, 'constructor', {
      value: { name: 'fake secret name' }
    })

    expect(safeError(error).type).toBe('Error')
  })

  test('has no stack when the error has none', () => {
    const error = errorWithMessage('fake-secret-detail')
    error.stack = undefined

    expect(safeError(error)).toEqual({ type: 'Error', code: 'Error' })
  })

  test('has no stack when the stack has no frames', () => {
    const error = errorWithMessage('fake-secret-detail')
    error.stack = 'Error: fake-secret-detail'

    expect(safeError(error)).not.toHaveProperty('stack')
  })

  test.each([
    ['a string', 'fake-secret-detail'],
    ['an object', { message: 'fake-secret-detail' }],
    ['nothing', undefined],
    ['null', null]
  ])(
    'gives only "unknown" for %s, which is not an error',
    (_scenario, value) => {
      expect(safeError(value)).toEqual({ type: 'unknown', code: 'unknown' })
    }
  )
})

describe('#safeErrorLike', () => {
  test('is an Error, so formatters that expect one still work, with the code as its message', () => {
    const error = errorWithMessage(`Token ${fakeToken} was refused`, {
      error: 'invalid_grant'
    })

    const result = safeErrorLike(error)

    expect(result).toBeInstanceOf(Error)
    expect(result.message).toBe('invalid_grant')
    expect(result.name).toBe('Error')
    expect(result.stack).toBe(safeError(error).stack)
    expect(JSON.stringify([result.message, result.stack])).not.toContain(
      fakeToken
    )
  })

  test('has an empty stack when the error has no frames', () => {
    const error = errorWithMessage('fake-secret-detail')
    error.stack = 'Error: fake-secret-detail'

    expect(safeErrorLike(error).stack).toBe('')
  })
})
