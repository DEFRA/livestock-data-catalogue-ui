// @vitest-environment jsdom
import { vi } from 'vitest'
import { createAll } from 'govuk-frontend'

import { buildSessionTimeout } from '#/config/nunjucks/context/build-session-timeout.js'
import { renderTimeoutWarning } from '#/test-helpers/timeout-warning.js'
import {
  announcementPoints,
  describeTimeLeft,
  isFreshMessage,
  requestTime,
  TimeoutWarning
} from './timeout-warning.js'

const second = 1000
// What the server sends: the idle limit less the minute a session can go unsaved
const idleSeconds = 4 * 60 * 60 - 60
const warningSeconds = 120
const idleMs = idleSeconds * second
const warningMs = warningSeconds * second
const signedIn = { auth: { isAuthenticated: true } }
const fakeCrumb = 'fake-crumb-token'
const extensions = 12
const noContent = { status: 204 }
const unauthorized = { status: 401 }
const serverError = { status: 500 }
// The real method, before a test replaces it: jsdom can't navigate
const realNavigateTo = TimeoutWarning.prototype.navigateTo

/** The browser's own <dialog> behaviour, which jsdom doesn't have */
function addDialogBehaviour() {
  const dialogPrototype = globalThis.HTMLDialogElement.prototype
  dialogPrototype.showModal = function showModal() {
    this.setAttribute('open', '')
    // A modal dialog moves focus to its first control
    this.querySelector('button').focus()
  }
  dialogPrototype.close = function close() {
    if (this.open) {
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
  }
}

function removeDialogBehaviour() {
  const dialogPrototype = globalThis.HTMLDialogElement.prototype
  delete dialogPrototype.showModal
  delete dialogPrototype.close
}

/**
 * What the browser says about the request that sent the page: made `agoMs`
 * ago, and, with `entries` given, a different answer
 */
function stubNavigation(agoMs, entries) {
  const performance = document.defaultView.performance
  const startMs = 1000
  Object.defineProperty(performance, 'timeOrigin', {
    value: Date.now() - agoMs - startMs,
    configurable: true
  })
  Object.defineProperty(performance, 'getEntriesByType', {
    value: () => entries ?? [{ requestStart: startMs }],
    configurable: true
  })
}

class FakeChannel {
  static instances = []

  constructor(name) {
    this.name = name
    this.listeners = []
    this.sent = []
    FakeChannel.instances.push(this)
  }

  addEventListener(_type, listener) {
    this.listeners.push(listener)
  }

  postMessage(data) {
    this.sent.push(data)
  }

  receive(data) {
    for (const listener of this.listeners) {
      listener({ data })
    }
  }
}

describe('#describeTimeLeft', () => {
  test.each([
    [120, '2 minutes'],
    [119, '1 minute'],
    [90, '1 minute'],
    [60, '1 minute'],
    [59, '59 seconds'],
    [10, '10 seconds'],
    [1, '1 second']
  ])(
    'says %i seconds as %j, never promising more time than there is',
    (seconds, words) => {
      expect(describeTimeLeft(seconds)).toBe(words)
    }
  )
})

describe('#isFreshMessage', () => {
  const now = 100000

  test.each([
    [{ type: 'activity', at: now }, true],
    [{ type: 'signed-out', at: now - 5000 }, true],
    [{ type: 'activity', at: now - 5001 }, false],
    [{ type: 'activity', at: now + 1 }, false],
    [{ type: 'activity', at: '100000' }, false],
    [{ type: 1, at: now }, false],
    ['activity', false],
    [null, false],
    [undefined, false]
  ])('says %j is fresh: %s', (message, expected) => {
    expect(isFreshMessage(message, now)).toBe(expected)
  })
})

describe('#requestTime', () => {
  const now = 1000000
  const windowWith = (performance) => ({ performance })

  test('is the time the request was made, from the navigation timing', () => {
    expect(
      requestTime(
        windowWith({
          timeOrigin: now - 4000,
          getEntriesByType: () => [{ requestStart: 1500 }]
        }),
        now
      )
    ).toBe(now - 2500)
  })

  test.each([
    ['no performance object', {}],
    ['no navigation timing', { performance: { timeOrigin: now } }],
    [
      'no navigation entry',
      { performance: { timeOrigin: now, getEntriesByType: () => [] } }
    ],
    [
      'a request start that is not a number',
      {
        performance: {
          timeOrigin: now,
          getEntriesByType: () => [{ requestStart: Number.NaN }]
        }
      }
    ],
    [
      'a request that is more than a minute old, as for a page restored from the cache',
      {
        performance: {
          timeOrigin: now - 120000,
          getEntriesByType: () => [{ requestStart: 0 }]
        }
      }
    ],
    [
      'a request in the future',
      {
        performance: {
          timeOrigin: now + 5000,
          getEntriesByType: () => [{ requestStart: 0 }]
        }
      }
    ]
  ])('is a little before now, with %s', (_scenario, win) => {
    expect(requestTime(win, now)).toBe(now - 2000)
  })
})

describe('#announcementPoints', () => {
  test('is each whole minute below the opening time, then 30 and 10 seconds', () => {
    expect(announcementPoints(120)).toEqual([60, 30, 10])
    expect(announcementPoints(300)).toEqual([240, 180, 120, 60, 30, 10])
  })

  test('leaves out the points at or above the opening time', () => {
    expect(announcementPoints(45)).toEqual([30, 10])
    expect(announcementPoints(30)).toEqual([10])
    expect(announcementPoints(20)).toEqual([10])
    expect(announcementPoints(10)).toEqual([])
  })
})

describe('The timeout warning', () => {
  const documentListeners = []
  let navigate
  let fetchMock
  let $dialog
  let $before

  beforeAll(() => {
    addDialogBehaviour()
  })

  afterAll(() => {
    removeDialogBehaviour()
  })

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-09T09:00:00.000Z') })
    // The page was requested just now, unless a test says otherwise
    stubNavigation(0)
    navigate = vi
      .spyOn(TimeoutWarning.prototype, 'navigateTo')
      .mockImplementation(() => {})
    fetchMock = vi.fn().mockResolvedValue(noContent)
    vi.stubGlobal('fetch', fetchMock)
    FakeChannel.instances = []
    vi.stubGlobal('BroadcastChannel', FakeChannel)
    // A component listens to the document, which every test shares
    const addListener = document.addEventListener.bind(document)
    vi.spyOn(document, 'addEventListener').mockImplementation(
      (type, listener, options) => {
        documentListeners.push([type, listener])
        addListener(type, listener, options)
      }
    )
    document.body.className = 'govuk-frontend-supported'
    Object.defineProperty(document, 'hidden', {
      value: false,
      configurable: true
    })
  })

  afterEach(() => {
    for (const [type, listener] of documentListeners) {
      document.removeEventListener(type, listener)
    }
    documentListeners.length = 0
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  /** A page with the warning the server sends, and a control the user was on */
  function start(options) {
    document.body.innerHTML = `<main><button id="before">Before</button></main>${renderTimeoutWarning(options)}`
    $dialog = document.querySelector('dialog')
    $before = document.getElementById('before')
    $before.focus()

    return createAll(TimeoutWarning)[0]
  }

  const status = () =>
    $dialog.querySelector('[data-app-timeout-warning-status]').textContent
  const countdown = () =>
    $dialog.querySelector('[data-app-timeout-warning-countdown]').textContent
  const errorMessage = () =>
    $dialog.querySelector('[data-app-timeout-warning-error]')
  const stayButton = () =>
    $dialog.querySelector('[data-app-timeout-warning-stay]')

  async function advance(ms) {
    await vi.advanceTimersByTimeAsync(ms)
  }

  /** Waits until the warning opens */
  async function waitForWarning() {
    await advance(idleMs - warningMs)
  }

  async function pressStaySignedIn() {
    stayButton().click()
    await advance(0)
  }

  describe('When it is set up', () => {
    test('counts from when the page was requested, from the browser, so the warning is never later than the end', async () => {
      stubNavigation(5000)
      start()

      await advance(idleMs - warningMs - 5001)
      expect($dialog.open).toBe(false)
      await advance(1)
      expect($dialog.open).toBe(true)
    })

    test('counts from a little before now when the browser has no navigation timing', async () => {
      stubNavigation(0, [])
      start()

      await advance(idleMs - warningMs - 2001)
      expect($dialog.open).toBe(false)
      await advance(1)
      expect($dialog.open).toBe(true)
    })

    test('is a closed dialog until the warning time, then opens 2 minutes before the idle limit', async () => {
      start()

      expect($dialog.open).toBe(false)
      await advance(idleMs - warningMs - 1)
      expect($dialog.open).toBe(false)
      await advance(1)
      expect($dialog.open).toBe(true)
    })

    test('opens at least 20 seconds before the session ends, whatever the warning time the server sets', async () => {
      start({
        sessionTimeout: {
          ...buildSessionTimeout(signedIn),
          warningSeconds: 20
        }
      })

      await advance(idleMs - 20 * second - 1)
      expect($dialog.open).toBe(false)
      await advance(1)
      expect($dialog.open).toBe(true)
      expect(navigate).not.toHaveBeenCalled()
    })

    test('takes its times and the signed out address from the data attributes', () => {
      const warning = start({
        sessionTimeout: {
          ...buildSessionTimeout(signedIn),
          idleSeconds: 600,
          warningSeconds: 30,
          timedOutPath: '/auth/timed-out'
        }
      })

      expect(warning.config).toEqual({
        idleSeconds: 600,
        warningSeconds: 30,
        timedOutUrl: '/auth/timed-out',
        signedOutUrl: '/auth/signed-out'
      })
    })

    test('does not fire at once for an idle limit too long for a timer', async () => {
      const longSeconds = 40 * 24 * 60 * 60
      start({
        sessionTimeout: {
          ...buildSessionTimeout(signedIn),
          idleSeconds: longSeconds
        }
      })

      await advance(60 * second)
      expect($dialog.open).toBe(false)
      expect(navigate).not.toHaveBeenCalled()

      await advance((longSeconds - warningSeconds) * second - 60 * second)
      expect($dialog.open).toBe(true)
    })

    test('has no warning in a browser with no dialog, and does not break the page', async () => {
      removeDialogBehaviour()
      try {
        const warning = start()
        await advance(idleMs)

        expect(warning).toBeInstanceOf(TimeoutWarning)
        expect($dialog.open).toBe(false)
        expect(navigate).not.toHaveBeenCalled()
      } finally {
        addDialogBehaviour()
      }
    })

    test.each([
      ['no idle time', { idleSeconds: undefined }],
      ['no warning time', { warningSeconds: undefined }],
      [
        'a warning time that is not shorter than the idle time',
        { warningSeconds: idleSeconds }
      ],
      ['a warning time of nothing', { warningSeconds: 0 }]
    ])('refuses to start with %s', (_scenario, override) => {
      document.body.innerHTML = renderTimeoutWarning({
        sessionTimeout: { ...buildSessionTimeout(signedIn), ...override }
      })

      expect(
        () => new TimeoutWarning(document.querySelector('dialog'))
      ).toThrow('The timeout warning needs an idle time')
    })
  })

  describe('When the warning opens', () => {
    test('moves focus into the dialog, to "Stay signed in"', async () => {
      start()

      await waitForWarning()

      expect($dialog.contains(document.activeElement)).toBe(true)
      expect(document.activeElement).toBe(stayButton())
    })

    test('says "For your security, we will sign you out in 2 minutes." in the polite status, and shows the time', async () => {
      start()

      await waitForWarning()

      expect(status()).toBe(
        'For your security, we will sign you out in 2 minutes.'
      )
      expect(countdown()).toBe('2 minutes')
      expect($dialog.querySelector('[role="status"]')).not.toBeNull()
      expect($dialog.querySelector('[aria-live]')).toBeNull()
    })

    test('shows the time left in whole minutes, then in seconds in the last minute, the same as the status says it', async () => {
      start()
      await waitForWarning()
      expect(countdown()).toBe('2 minutes')

      await advance(second)
      expect(countdown()).toBe('1 minute')
      await advance(59 * second)
      expect(countdown()).toBe('1 minute')
      await advance(second)
      expect(countdown()).toBe('59 seconds')
      await advance(29 * second)
      expect(countdown()).toBe('30 seconds')
      await advance(29 * second)
      expect(countdown()).toBe('1 second')
    })

    test('changes the status only at 2 minutes, 1 minute, 30 seconds and 10 seconds, not every second', async () => {
      start()
      await waitForWarning()
      const said = [{ left: warningSeconds, text: status() }]

      for (let elapsed = 1; elapsed < warningSeconds; elapsed++) {
        await advance(second)
        if (status() !== said.at(-1).text) {
          said.push({ left: warningSeconds - elapsed, text: status() })
        }
      }

      expect(said).toEqual([
        {
          left: 120,
          text: 'For your security, we will sign you out in 2 minutes.'
        },
        {
          left: 60,
          text: 'For your security, we will sign you out in 1 minute.'
        },
        {
          left: 30,
          text: 'For your security, we will sign you out in 30 seconds.'
        },
        {
          left: 10,
          text: 'For your security, we will sign you out in 10 seconds.'
        }
      ])
    })

    test('says the time again from the time left, when the timer ran late', async () => {
      start()
      await advance(idleMs - warningMs)
      vi.setSystemTime(Date.now() + 65 * second)
      await advance(second)

      expect(status()).toBe(
        'For your security, we will sign you out in 1 minute.'
      )
    })

    test('has the dialog named by its heading and described by the status, and hides the changing time from screen readers', async () => {
      start()

      expect($dialog.getAttribute('aria-labelledby')).toBe(
        'app-timeout-warning-title'
      )
      expect($dialog.getAttribute('aria-describedby')).toBe(
        'app-timeout-warning-status'
      )
      expect(
        $dialog
          .querySelector('[data-app-timeout-warning-countdown]')
          .closest('p')
          .getAttribute('aria-hidden')
      ).toBe('true')
    })
  })

  describe('Staying signed in', () => {
    test('is a POST of the CSRF token to the stay signed in address, from the same site', async () => {
      start()
      await waitForWarning()

      await pressStaySignedIn()

      expect(fetchMock).toHaveBeenCalledTimes(1)
      const [address, options] = fetchMock.mock.calls[0]
      expect(new URL(address).pathname).toBe('/auth/stay-signed-in')
      expect(options.method).toBe('POST')
      expect(options.headers['Content-Type']).toBe(
        'application/x-www-form-urlencoded'
      )
      expect(options.credentials).toBe('same-origin')
      expect(options.body.toString()).toBe(`crumb=${fakeCrumb}`)
    })

    test('closes the warning, and returns focus to where it was', async () => {
      start()
      await waitForWarning()
      expect(document.activeElement).toBe(stayButton())

      await pressStaySignedIn()

      expect($dialog.open).toBe(false)
      expect(document.activeElement).toBe($before)
    })

    test('closes the warning when focus was on something that has gone from the page, without failing', async () => {
      start()
      await waitForWarning()
      $before.remove()

      await pressStaySignedIn()

      expect($dialog.open).toBe(false)
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    test('starts the idle time again, so the warning opens again 2 minutes before the new end', async () => {
      start()
      await waitForWarning()
      await advance(30 * second)
      await pressStaySignedIn()

      await advance(idleMs - warningMs - 1)
      expect($dialog.open).toBe(false)
      await advance(1)

      expect($dialog.open).toBe(true)
      expect(navigate).not.toHaveBeenCalled()
    })

    test('works at least 10 times in a row, and the user is never sent to the signed out page', async () => {
      start()

      for (let count = 1; count <= extensions; count++) {
        await waitForWarning()
        expect($dialog.open).toBe(true)
        await pressStaySignedIn()
        expect($dialog.open).toBe(false)
        expect(fetchMock).toHaveBeenCalledTimes(count)
      }

      expect(navigate).not.toHaveBeenCalled()
    })

    test('starts the idle time again from when the request was sent, not when the answer came', async () => {
      start()
      await waitForWarning()
      let answer
      fetchMock.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve
        })
      )
      stayButton().click()
      await advance(3000)
      answer(noContent)
      await advance(0)

      await advance(idleMs - warningMs - 3001)
      expect($dialog.open).toBe(false)
      await advance(1)
      expect($dialog.open).toBe(true)
    })

    test('runs when Escape is pressed, and does not close the dialog itself', async () => {
      start()
      await waitForWarning()
      const escape = new Event('cancel', { cancelable: true })

      $dialog.dispatchEvent(escape)
      await advance(0)

      expect(escape.defaultPrevented).toBe(true)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(new URL(fetchMock.mock.calls[0][0]).pathname).toBe(
        '/auth/stay-signed-in'
      )
      expect($dialog.open).toBe(false)
      expect(document.activeElement).toBe($before)
    })

    test('runs when the browser closes the dialog on its own, as a second Escape can', async () => {
      start()
      await waitForWarning()

      $dialog.close()
      await advance(0)

      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect($dialog.open).toBe(false)
    })

    test('sends one request, however often the button is pressed before the answer', async () => {
      start()
      await waitForWarning()
      let answer
      fetchMock.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve
        })
      )

      stayButton().click()
      stayButton().click()
      $dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
      answer(noContent)
      await advance(0)

      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    test('goes to the signed out page when the session has ended (401), and shows no error', async () => {
      start()
      await waitForWarning()
      fetchMock.mockResolvedValue(unauthorized)

      await pressStaySignedIn()

      expect(navigate).toHaveBeenCalledWith('/auth/timed-out')
      expect(errorMessage().hidden).toBe(true)
    })

    test.each([
      [
        'an error from the server',
        () => fetchMock.mockResolvedValue(serverError)
      ],
      [
        'a request that cannot be made',
        () => fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
      ],
      ['a redirect', () => fetchMock.mockResolvedValue({ status: 0 })]
    ])(
      'keeps the warning open and says so when there is %s, so a failure is never taken for success',
      async (_scenario, fail) => {
        start()
        await waitForWarning()
        fail()

        await pressStaySignedIn()

        expect($dialog.open).toBe(true)
        expect(errorMessage().hidden).toBe(false)
        expect(errorMessage().textContent).toContain(
          'We could not keep you signed in. Try again, or sign out.'
        )
        expect(errorMessage().getAttribute('role')).toBe('alert')
        expect(navigate).not.toHaveBeenCalled()
      }
    )

    test('shows the error, and lets the user try again, when something unexpected goes wrong after the answer', async () => {
      start()
      await waitForWarning()
      vi.spyOn(TimeoutWarning.prototype, 'restart').mockImplementationOnce(
        () => {
          throw new Error('fake unexpected failure')
        }
      )

      await pressStaySignedIn()

      expect(errorMessage().hidden).toBe(false)
      expect($dialog.open).toBe(true)

      await pressStaySignedIn()

      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect($dialog.open).toBe(false)
    })

    test('hides the error while it tries again, and shows it again when the second try fails too, so it is announced each time', async () => {
      start()
      await waitForWarning()
      fetchMock.mockResolvedValueOnce(serverError)
      await pressStaySignedIn()
      expect(errorMessage().hidden).toBe(false)
      const shown = []
      let answer
      fetchMock.mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve
        })
      )

      stayButton().click()
      shown.push(errorMessage().hidden)
      answer(serverError)
      await advance(0)
      shown.push(errorMessage().hidden)

      expect(shown).toEqual([true, false])
      expect($dialog.open).toBe(true)
    })

    test('lets the user try again after an error, and hides the error when the warning opens next', async () => {
      start()
      await waitForWarning()
      fetchMock.mockResolvedValueOnce(serverError)
      await pressStaySignedIn()

      await pressStaySignedIn()

      expect($dialog.open).toBe(false)
      expect(fetchMock).toHaveBeenCalledTimes(2)
      await waitForWarning()
      expect(errorMessage().hidden).toBe(true)
    })

    test('shows the error again when the browser had closed the dialog and the request fails', async () => {
      start()
      await waitForWarning()
      fetchMock.mockResolvedValue(serverError)

      $dialog.close()
      await advance(0)

      expect($dialog.open).toBe(true)
      expect(errorMessage().hidden).toBe(false)
    })
  })

  describe('Signing out from the warning', () => {
    test('is a POST form with the CSRF token, sent to the sign out address by the button, not by the script', async () => {
      start()
      await waitForWarning()
      const $form = $dialog.querySelector('form')
      const $signOut = $form.querySelector('button[formaction]')
      let submitter

      $form.addEventListener('submit', (event) => {
        event.preventDefault()
        submitter = event.submitter
      })
      $signOut.click()
      await advance(0)

      expect($form.getAttribute('method')).toBe('post')
      expect($form.querySelector('input[name="crumb"]').value).toBe(fakeCrumb)
      expect($signOut.textContent.trim()).toBe('Sign out')
      expect($signOut.getAttribute('formaction')).toBe('/auth/sign-out')
      expect(submitter).toBe($signOut)
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })

  describe('When the time runs out', () => {
    test('goes to the signed out page when the idle time ends, and sends nothing', async () => {
      start()
      await waitForWarning()

      await advance(warningMs - 1)
      expect(navigate).not.toHaveBeenCalled()
      await advance(1)

      expect(navigate).toHaveBeenCalledTimes(1)
      expect(navigate).toHaveBeenCalledWith('/auth/timed-out')
      expect(fetchMock).not.toHaveBeenCalled()
    })

    test('goes only once, and stays signed in no more once it has', async () => {
      start()
      await waitForWarning()
      await advance(warningMs)

      await advance(60 * second)
      await pressStaySignedIn()

      expect(navigate).toHaveBeenCalledTimes(1)
      expect(fetchMock).not.toHaveBeenCalled()
    })

    test('goes at once when a sleeping tab wakes up after the time has gone', async () => {
      start()
      vi.setSystemTime(Date.now() + idleMs + second)

      document.dispatchEvent(new Event('visibilitychange'))
      await advance(0)

      expect(navigate).toHaveBeenCalledWith('/auth/timed-out')
    })

    test('opens the warning when a sleeping tab wakes up inside the warning time, and says the time that is left', async () => {
      start()
      vi.setSystemTime(Date.now() + idleMs - 50 * second)

      document.dispatchEvent(new Event('visibilitychange'))
      await advance(0)

      expect($dialog.open).toBe(true)
      expect(status()).toBe(
        'For your security, we will sign you out in 50 seconds.'
      )
      expect(countdown()).toBe('50 seconds')
    })

    test('does nothing more when a tab is shown again after it has gone to the signed out page', async () => {
      start()
      await advance(idleMs)
      navigate.mockClear()

      document.dispatchEvent(new Event('visibilitychange'))
      await advance(second)

      expect(navigate).not.toHaveBeenCalled()
    })

    test('goes to the signed out page by loading its address', () => {
      const assign = vi.fn()

      realNavigateTo.call(
        { document: { defaultView: { location: { assign } } } },
        '/auth/timed-out'
      )

      expect(assign).toHaveBeenCalledWith('/auth/timed-out')
    })

    test('does nothing when a hidden tab is still hidden', async () => {
      start()
      Object.defineProperty(document, 'hidden', {
        value: true,
        configurable: true
      })
      vi.setSystemTime(Date.now() + idleMs - 90 * second)

      document.dispatchEvent(new Event('visibilitychange'))
      await advance(0)

      expect($dialog.open).toBe(false)
    })

    test('counts the time left while the warning is open, when the tab is shown again', async () => {
      start()
      await waitForWarning()
      vi.setSystemTime(Date.now() + 70 * second)

      document.dispatchEvent(new Event('visibilitychange'))

      expect(countdown()).toBe('50 seconds')
    })
  })

  describe('Another tab of the same browser', () => {
    const channel = () => FakeChannel.instances.at(-1)
    const activity = (at = Date.now()) => ({ type: 'activity', at })
    const signedOut = (reason, at = Date.now()) => ({
      type: 'signed-out',
      reason,
      at
    })

    test('is told when the page loads, from when it was requested, and when the user stays signed in, from when that was sent, because both start the idle time again', async () => {
      const loadedAt = Date.now()
      start()
      expect(channel().name).toBe('app-timeout-warning')
      expect(channel().sent).toEqual([{ type: 'activity', at: loadedAt }])

      await waitForWarning()
      const sentAt = Date.now()
      await pressStaySignedIn()

      expect(channel().sent).toEqual([
        { type: 'activity', at: loadedAt },
        { type: 'activity', at: sentAt }
      ])
    })

    test('starts the idle time again here when it is used, so a tab left open does not warn about a session that is alive', async () => {
      start()
      await advance(idleMs - warningMs - 60 * second)

      channel().receive(activity())
      await advance(120 * second)
      expect($dialog.open).toBe(false)
      await advance(idleMs - warningMs - 120 * second)

      expect($dialog.open).toBe(true)
      expect(navigate).not.toHaveBeenCalled()
    })

    test('counts from when the other tab says it was used', async () => {
      start()
      await advance(second)

      channel().receive(activity(Date.now() - 3 * second))
      await advance(idleMs - warningMs - 3 * second - 1)
      expect($dialog.open).toBe(false)
      await advance(1)

      expect($dialog.open).toBe(true)
    })

    test('closes the warning here without sending anything, when it is used while the warning is open', async () => {
      start()
      await waitForWarning()

      channel().receive(activity())
      await advance(0)

      expect($dialog.open).toBe(false)
      expect(fetchMock).not.toHaveBeenCalled()
      expect(document.activeElement).toBe($before)
      await advance(warningMs)
      expect(navigate).not.toHaveBeenCalled()
    })

    test.each([
      [
        'a message more than a few seconds old',
        () => activity(Date.now() - 5001)
      ],
      ['a message from the future', () => activity(Date.now() + 1000)],
      ['a message with no time', () => ({ type: 'activity' })],
      ['a message with no type', () => ({ at: Date.now() })],
      ['a message that is a word, as an older version sent', () => 'activity'],
      ['a message of another kind', () => ({ type: 'other', at: Date.now() })],
      ['no message', () => undefined],
      ['an empty message', () => null]
    ])('ignores %s', async (_scenario, message) => {
      start()
      await waitForWarning()

      channel().receive(message())
      await advance(0)

      expect($dialog.open).toBe(true)
      expect(navigate).not.toHaveBeenCalled()
    })

    test('takes a message that is just inside the few seconds', async () => {
      start()
      await waitForWarning()

      channel().receive(activity(Date.now() - 5000))
      await advance(0)

      expect($dialog.open).toBe(false)
    })

    test.each([
      ['the time ran out there', 'timed-out', '/auth/timed-out'],
      ['the user chose to sign out there', 'user', '/auth/signed-out'],
      ['a reason this tab does not know', 'something else', '/auth/timed-out'],
      ['no reason', undefined, '/auth/timed-out']
    ])(
      'goes to the signed out page, when %s',
      async (_scenario, reason, url) => {
        start()

        channel().receive(signedOut(reason))
        await advance(0)

        expect(navigate).toHaveBeenCalledTimes(1)
        expect(navigate).toHaveBeenCalledWith(url)
      }
    )

    test('goes to its own address for the signed out page, never to one in the message', async () => {
      start()

      channel().receive({
        ...signedOut('user'),
        url: 'https://evil.example/'
      })
      channel().receive({ ...signedOut('https://evil.example/') })

      expect(navigate.mock.calls.flat()).toEqual([
        '/auth/signed-out',
        '/auth/timed-out'
      ])
    })

    test('does not tell the other tabs again when one of them has told it, and stops counting', async () => {
      start()
      channel().sent.length = 0

      channel().receive(signedOut('timed-out'))
      await advance(idleMs)

      expect(channel().sent).toEqual([])
      expect(navigate).toHaveBeenCalledTimes(1)
      expect($dialog.open).toBe(false)
    })

    test('does not go to the signed out page for a sign out message that is stale', async () => {
      start()

      channel().receive(signedOut('user', Date.now() - 6 * second))

      expect(navigate).not.toHaveBeenCalled()
    })

    test('tells them when the time runs out here, so they go to the signed out page too', async () => {
      start()
      await waitForWarning()
      channel().sent.length = 0

      await advance(warningMs)

      expect(channel().sent).toEqual([
        { type: 'signed-out', reason: 'timed-out', at: Date.now() }
      ])
    })

    test('tells them when the session has ended, which "Stay signed in" finds out', async () => {
      start()
      await waitForWarning()
      channel().sent.length = 0
      fetchMock.mockResolvedValue(unauthorized)

      await pressStaySignedIn()

      expect(channel().sent).toEqual([
        { type: 'signed-out', reason: 'timed-out', at: Date.now() }
      ])
    })

    test('tells them when the user chooses to sign out, and does not stop the form being sent', async () => {
      start()
      await waitForWarning()
      channel().sent.length = 0
      const $form = $dialog.querySelector('form')
      let submitted = false
      $form.addEventListener('submit', (event) => {
        event.preventDefault()
        submitted = true
      })

      $dialog.querySelector('button[formaction]').click()
      await advance(0)

      expect(channel().sent).toEqual([
        { type: 'signed-out', reason: 'user', at: Date.now() }
      ])
      expect(submitted).toBe(true)
      expect(navigate).not.toHaveBeenCalled()
    })

    test('is not used in a browser with no BroadcastChannel, and the warning still works', async () => {
      vi.stubGlobal('BroadcastChannel', undefined)
      start()

      await waitForWarning()
      await pressStaySignedIn()

      expect($dialog.open).toBe(false)
      expect(FakeChannel.instances).toHaveLength(0)
    })
  })
})
