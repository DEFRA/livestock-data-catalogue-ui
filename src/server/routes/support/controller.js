import { config } from '#/config/config.js'
import { formatDuration } from '#/server/common/helpers/format-duration.js'
import { buildMailtoLink } from '#/server/common/helpers/mailto-link.js'

const subjectPrefix = 'Livestock Data Catalogue'
const millisecondsInSecond = 1000

// Open to everyone, but someone who is signed in still sees the Sign out link
const openToEveryone = { auth: { mode: 'try' } }

/**
 * The feedback address from the settings, and a link that starts a message to
 * it with a subject naming what the message is about. The address is a team
 * mailbox, never a person's.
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
      pageTitle: 'Accessibility statement',
      idleTime: formatDuration(config.get('session.cookie.ttl')),
      absoluteTime: formatDuration(config.get('session.absoluteTtl')),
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
      absoluteTime: formatDuration(config.get('session.absoluteTtl')),
      signInStateTime: formatDuration(config.get('auth.stateTtl')),
      permissionsTime: formatDuration(
        config.get('userPermissions.cacheSeconds') * millisecondsInSecond
      ),
      ...feedbackContact('privacy')
    })
  }
}
