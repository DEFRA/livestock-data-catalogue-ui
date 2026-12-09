import { config } from '#/config/config.js'
import { buildSessionTimeout } from './build-session-timeout.js'

const signedIn = { auth: { isAuthenticated: true } }
const oneMinuteMs = 60 * 1000
const fourHoursMs = 4 * 60 * 60 * 1000
const absoluteTtl = config.get('session.absoluteTtl')

/** A signed in user who signed in so long ago that this much time is left before the absolute end */
function withTimeLeft(timeLeftMs) {
  return {
    auth: {
      isAuthenticated: true,
      credentials: {
        signedInAt: new Date(
          Date.now() - absoluteTtl + timeLeftMs
        ).toISOString()
      }
    }
  }
}

describe('#buildSessionTimeout', () => {
  test('gives the idle time, less a minute because a session is saved at most once a minute, the warning time and the addresses the warning uses, to a signed in user', () => {
    expect(buildSessionTimeout(signedIn)).toEqual({
      idleSeconds: 4 * 60 * 60 - 60,
      warningSeconds: 120,
      warningText: '2 minutes',
      staySignedInPath: '/auth/stay-signed-in',
      signOutPath: '/auth/sign-out',
      timedOutPath: '/auth/timed-out',
      signedOutPath: '/auth/signed-out'
    })
    expect(config.get('session.cookie.ttl')).toBe(fourHoursMs)
    expect(config.get('session.warningSeconds')).toBe(120)
  })

  test('gives the same to someone who has just signed in, with 21 hours left before the absolute end', () => {
    expect(buildSessionTimeout(withTimeLeft(absoluteTtl))).toMatchObject({
      idleSeconds: 4 * 60 * 60 - 60
    })
  })

  test('gives the warning to someone with more time left before the absolute end than the idle time', () => {
    expect(
      buildSessionTimeout(withTimeLeft(fourHoursMs + 5 * oneMinuteMs))
    ).toMatchObject({ idleSeconds: 4 * 60 * 60 - 60 })
  })

  test.each([
    ['less time than the idle time', fourHoursMs - 5 * oneMinuteMs],
    ['2 minutes', 2 * oneMinuteMs],
    ['no time', 0],
    ['no time, and past it', -oneMinuteMs]
  ])(
    'gives no warning to someone with %s left before the absolute end, because the session ends then whatever they do and staying signed in could not extend it',
    (_scenario, timeLeftMs) => {
      expect(buildSessionTimeout(withTimeLeft(timeLeftMs))).toBeUndefined()
    }
  )

  test('gives no warning to a session with a sign-in time that cannot be read, which has no time left', () => {
    expect(
      buildSessionTimeout({
        auth: {
          isAuthenticated: true,
          credentials: { signedInAt: 'not a time' }
        }
      })
    ).toBeUndefined()
  })

  test.each([
    ['the cookie', 'session.cookie.ttl', 3600000, 'session.cache.ttl', 7200000],
    [
      'the session store',
      'session.cache.ttl',
      1800000,
      'session.cookie.ttl',
      3600000
    ]
  ])(
    'counts the idle time from the shorter of the two limits, when %s has the shorter one',
    (_which, shorterSetting, shorterMs, longerSetting, longerMs) => {
      const original = [config.get(shorterSetting), config.get(longerSetting)]
      config.set(shorterSetting, shorterMs)
      config.set(longerSetting, longerMs)
      config.set('session.warningSeconds', 30)
      try {
        expect(buildSessionTimeout(signedIn)).toMatchObject({
          idleSeconds: shorterMs / 1000 - 60,
          warningSeconds: 30,
          warningText: '30 seconds'
        })
      } finally {
        config.set(shorterSetting, original[0])
        config.set(longerSetting, original[1])
        config.set('session.warningSeconds', 120)
      }
    }
  )

  test.each([
    ['someone who is not signed in', { auth: { isAuthenticated: false } }],
    ['a request with no authentication', {}],
    ['no request', undefined]
  ])('gives nothing to %s, so their pages have no warning', (_who, request) => {
    expect(buildSessionTimeout(request)).toBeUndefined()
  })
})
