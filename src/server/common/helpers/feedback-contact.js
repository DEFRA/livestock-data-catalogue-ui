import { config } from '#/config/config.js'
import { buildMailtoLink } from './mailto-link.js'

const subjectPrefix = 'Livestock Data Catalogue'

export function feedbackContact(subject) {
  const feedbackEmail = config.get('feedbackEmail')

  return {
    feedbackEmail,
    feedbackLink: buildMailtoLink(feedbackEmail, `${subjectPrefix}: ${subject}`)
  }
}
