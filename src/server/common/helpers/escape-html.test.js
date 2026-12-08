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
})
