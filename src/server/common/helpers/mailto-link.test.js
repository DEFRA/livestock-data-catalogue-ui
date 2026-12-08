import { buildMailtoLink } from './mailto-link.js'

describe('#buildMailtoLink', () => {
  test('Should build a mailto link with an encoded subject', () => {
    expect(
      buildMailtoLink(
        'feedback@example.gov.uk',
        'Livestock Data Catalogue: report a problem'
      )
    ).toBe(
      'mailto:feedback@example.gov.uk?subject=Livestock%20Data%20Catalogue%3A%20report%20a%20problem'
    )
  })

  test('Should build a link with no subject when none is given', () => {
    expect(buildMailtoLink('example.person@example.gov.uk')).toBe(
      'mailto:example.person@example.gov.uk'
    )
    expect(buildMailtoLink('a?b&c#d@example.gov.uk')).toBe(
      'mailto:a%3Fb%26c%23d@example.gov.uk'
    )
  })

  test('Should encode characters in the address that could start a new part of the link', () => {
    expect(buildMailtoLink('a?b&c#d@example.gov.uk', 'Subject')).toBe(
      'mailto:a%3Fb%26c%23d@example.gov.uk?subject=Subject'
    )
  })

  test('Should encode characters in the subject that could add headers to the message', () => {
    const link = buildMailtoLink(
      'feedback@example.gov.uk',
      'Hello&cc=someone@example.gov.uk\r\nBcc: other@example.gov.uk'
    )

    expect(link).toBe(
      'mailto:feedback@example.gov.uk?subject=Hello%26cc%3Dsomeone%40example.gov.uk%0D%0ABcc%3A%20other%40example.gov.uk'
    )
    expect(link.split('?')).toHaveLength(2)
    expect(link).not.toMatch(/&|\r|\n/)
  })
})
