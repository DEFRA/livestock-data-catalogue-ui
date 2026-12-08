import { config } from '#/config/config.js'
import { buildMailtoLink } from './mailto-link.js'

const subjectPrefix = 'Livestock Data Catalogue'

/**
 * The feedback address from the settings, and a link that starts a message to
 * it with a subject naming what the message is about. The address is a team
 * mailbox, never a person's. The support pages and the outcome pages show it
 * as the service's contact details.
 * @param {string} subject - what the message is about
 * @returns {{ feedbackEmail: string, feedbackLink: string }}
 */
export function feedbackContact(subject) {
  const feedbackEmail = config.get('feedbackEmail')

  return {
    feedbackEmail,
    feedbackLink: buildMailtoLink(feedbackEmail, `${subjectPrefix}: ${subject}`)
  }
}
