// Times that the session's settings and checks share. No imports, so the
// start-up checks (which config.js runs) can read them too.

const oneMinuteMs = 60 * 1000

/**
 * A session is saved again after an accepted request at most this often, unless
 * its access token was refreshed (which saves it anyway). Each save is a write
 * to Redis, and a page loaded twice in a few seconds needs only one. So the
 * session may have been saved up to this long before the page's request, and
 * the timeout warning counts the idle time less this much (ADR 0014).
 */
export const sessionRenewIntervalMs = oneMinuteMs
