import { config } from '#/config/config.js'
import { formatDuration } from '#/server/common/helpers/format-duration.js'
import { buildMailtoLink } from '#/server/common/helpers/mailto-link.js'

const subjectPrefix = 'Livestock Data Catalogue'

// Open to everyone, but someone who is signed in still sees the Sign out link
const openToEveryone = { auth: { mode: 'try' } }

/**
 * The feedback address from the settings, and a link that starts a message
 * about the page the user came from. A team mailbox, never a person's address.
 * @param {string} subject - what the message is about
 */
function feedbackContact(subject) {
  const feedbackEmail = config.get('feedbackEmail')

  return {
    feedbackEmail,
    feedbackLink: buildMailtoLink(feedbackEmail, `${subjectPrefix}: ${subject}`)
  }
}

export const reportAProblemController = {
  method: 'GET',
  path: '/report-a-problem',
  options: openToEveryone,
  handler(_request, h) {
    return h.view('support/report-a-problem', {
      pageTitle: 'Report a problem',
      ...feedbackContact('report a problem')
    })
  }
}

export const accessibilityStatementController = {
  method: 'GET',
  path: '/accessibility-statement',
  options: openToEveryone,
  handler(_request, h) {
    return h.view('support/accessibility-statement', {
      pageTitle: 'Accessibility statement for the Livestock Data Catalogue',
      idleTime: formatDuration(config.get('session.cookie.ttl')),
      ...feedbackContact('accessibility')
    })
  }
}

export const privacyController = {
  method: 'GET',
  path: '/privacy',
  options: openToEveryone,
  handler(_request, h) {
    return h.view('support/privacy', {
      pageTitle: 'Privacy notice',
      sessionKeptFor: formatDuration(config.get('session.cache.ttl')),
      ...feedbackContact('privacy')
    })
  }
}
