import { escapeHtml } from './escape-html.js'

describe('#escapeHtml', () => {
  test('Should make every character that can start markup harmless', () => {
    expect(escapeHtml(`<img src="x" onerror='a&b'>`)).toBe(
      '&lt;img src=&quot;x&quot; onerror=&#39;a&amp;b&#39;&gt;'
    )
  })

  test('Should leave plain text, including Welsh letters, as it is', () => {
    expect(escapeHtml('gwartheg a defaid â ŵ')).toBe('gwartheg a defaid â ŵ')
  })

  test.each([
    [42, '42'],
    [null, ''],
    [undefined, '']
  ])('Should make %s text, and nothing the empty text', (value, expected) => {
    expect(escapeHtml(value)).toBe(expected)
  })

  test.each([[{}], [['<a>']], [true], [() => {}]])(
    'Should refuse %s, which would become "[object Object]" or other text nobody meant',
    (value) => {
      expect(() => escapeHtml(value)).toThrow(TypeError)
    }
  )
})
