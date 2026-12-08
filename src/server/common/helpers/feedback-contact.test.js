import { config } from '#/config/config.js'
import { feedbackContact } from './feedback-contact.js'

describe('#feedbackContact', () => {
  test('Should give the feedback address from the settings and a link with the subject', () => {
    const { feedbackEmail, feedbackLink } = feedbackContact('privacy')

    expect(feedbackEmail).toBe(config.get('feedbackEmail'))
    expect(feedbackLink).toMatch(/^mailto:/)
    expect(decodeURIComponent(feedbackLink)).toContain(
      'subject=Livestock Data Catalogue: privacy'
    )
  })

  test('Should encode a subject so it cannot add a part to the link', () => {
    const { feedbackLink } = feedbackContact('a&b=c?d#e')

    expect(feedbackLink.split('?')).toHaveLength(2)
    expect(feedbackLink).not.toContain('&b=c')
    expect(feedbackLink).not.toContain('#')
  })
})
