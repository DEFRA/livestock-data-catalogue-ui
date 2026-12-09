import { config } from '#/config/config.js'
import { buildSessionTimeout } from './build-session-timeout.js'

const signedIn = { auth: { isAuthenticated: true } }

describe('#buildSessionTimeout', () => {
  test('gives the idle time and the warning time from the settings, and the addresses the warning uses, to a signed in user', () => {
    expect(buildSessionTimeout(signedIn)).toEqual({
      idleSeconds: 4 * 60 * 60,
      warningSeconds: 120,
      warningText: '2 minutes',
      staySignedInPath: '/auth/stay-signed-in',
      signOutPath: '/auth/sign-out',
      timedOutPath: '/auth/timed-out'
    })
    expect(config.get('session.cookie.ttl')).toBe(4 * 60 * 60 * 1000)
    expect(config.get('session.warningSeconds')).toBe(120)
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
          idleSeconds: shorterMs / 1000,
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
