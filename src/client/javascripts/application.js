import {
  createAll,
  Button,
  CharacterCount,
  Checkboxes,
  ErrorSummary,
  NotificationBanner,
  Radios,
  SkipLink
} from 'govuk-frontend'

import { TimeoutWarning } from './components/timeout-warning.js'

createAll(Button)
createAll(CharacterCount)
createAll(Checkboxes)
createAll(ErrorSummary)
createAll(NotificationBanner)
createAll(Radios)
createAll(SkipLink)
// The warning before the session's idle limit ends (WCAG 2.2.1, ADR 0014)
createAll(TimeoutWarning)
