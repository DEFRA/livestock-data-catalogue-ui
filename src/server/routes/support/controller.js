import { config } from '#/config/config.js'
import { feedbackContact } from '#/server/common/helpers/feedback-contact.js'
import { formatDuration } from '#/server/common/helpers/format-duration.js'

const millisecondsInSecond = 1000

// Open to everyone, but someone who is signed in still sees the Sign out link
const openToEveryone = { auth: { mode: 'try' } }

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
      warningTime: formatDuration(
        config.get('session.warningSeconds') * millisecondsInSecond
      ),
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
